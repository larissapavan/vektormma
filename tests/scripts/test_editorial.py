import shutil

import pytest

from scripts import editorial
from scripts.card_changes import compare


def test_change_detection_does_not_infer_cancellation():
    seen = {"event": "Card", "weight": "A", "time": "09:00", "source": "ONE"}
    prev = {"one|2030-01-01|A|B": seen}
    current = {"one|2030-01-01|A|C": seen}
    events, gaps = compare(prev, current, set(), "2029-12-01")
    assert gaps == list(prev)
    assert [x[4] for x in events] == ["removed", "replacement"]
    events, gaps = compare(
        prev,
        {next(iter(prev)): {**seen, "weight": "B", "time": "10:00"}},
        set(),
        "2029-12-01",
    )
    assert [x[4] for x in events] == ["weight", "time"]
    assert not gaps


def test_booking_correction_and_undo(tmp_path, monkeypatch):
    f = tmp_path / "upcoming_events.csv"
    f.write_text(
        "event_name,event_date,fighter_1,fighter_2,weight_class,winner,method\nCard,2030-01-01,A,B,Lightweight,,\n"
    )
    shutil.copy(f, tmp_path / "manual_fights.csv")
    monkeypatch.setattr(editorial, "RAW", tmp_path)
    params = dict(
        action="cancelar",
        org="ufc",
        day="2030-01-01",
        event="Card",
        athlete="B",
        opponent="A",
        source="https://example.org/card",
    )
    original = f.read_text()
    editorial.edit(params, "reviewer", "1")
    assert not editorial.load(f)
    f.write_text(original.replace("Lightweight", "Heavyweight"))
    editorial.preserve()
    assert not editorial.load(f)
    editorial.edit(dict(action="desfazer", org="ufc", athlete="1"), "reviewer", "2")
    assert f.read_text() == original
    assert not editorial.active()
    with pytest.raises(ValueError):
        editorial.edit({**params, "org": "../"}, "reviewer", "3")


def test_swap_and_undo_rank(tmp_path, monkeypatch):
    monkeypatch.setattr(editorial, "RAW", tmp_path)
    f = tmp_path / "rankings.csv"
    f.write_text("category,fighter,rank,rank_change\nFlyweight,A,1,\nFlyweight,B,2,\n")
    before = f.read_bytes()
    args = dict(org="ufc", event="Flyweight", athlete="B", action="ranking", value="1")
    with pytest.raises(ValueError):
        editorial.edit(args, "writer", "1")
    assert f.read_bytes() == before
    editorial.edit(dict(**args, source="https://example.com"), "writer", "2")
    assert [r["rank"] for r in editorial.load(f)] == ["2", "1"]
    editorial.edit(dict(org="ufc", action="desfazer", athlete="2"), "writer", "3")
    assert f.read_bytes() == before


def test_confirmed_cancellation_can_also_have_a_replacement():
    row = {"event": "Card", "source": "UFC"}
    old = {"ufc|2030-01-01|A|B": row}
    new = {"ufc|2030-01-01|A|C": row}
    events, gaps = compare(old, new, set(old), "2029-12-01")
    assert not gaps
    assert [entry[4:7] for entry in events] == [["replacement", "A × C", "A × B"]]
