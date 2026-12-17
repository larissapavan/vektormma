import pandas as pd
import pytest

from backend.app.services import event_page_service as service


def fight(a, b, winner=None, method=None):
    return {"fighter_1": a, "fighter_2": b, "winner": winner, "method": method, "weight_class": "Lightweight"}


def event(name, day, fights):
    return {"name": name, "date": day, "location": "Las Vegas", "fights": fights}


LOG = pd.DataFrame(
    [
        {"event_date": "2026-11-14", "fighter_1": "Ana Silva", "fighter_2": "Bia Costa", "predicted_winner": "Ana Silva", "confidence": "0.71"},
        {"event_date": "2026-11-14", "fighter_1": "Cid Lima", "fighter_2": "Davi Rocha", "predicted_winner": "Cid Lima", "confidence": "0.64"},
        {"event_date": "2026-12-05", "fighter_1": "Eli Souza", "fighter_2": "Fabio Dias", "predicted_winner": "Fabio Dias", "confidence": "0.58"},
    ]
)


@pytest.fixture
def sources(monkeypatch):
    past = [
        event("UFC 334: Gané vs. Hokit", "2026-11-14", [fight("Bia Costa", "Ana Silva", "Ana Silva", "KO/TKO"), fight("Cid Lima", "Davi Rocha", "Davi Rocha", "U-DEC")]),
        event("UFC Fight Night: Smith vs. Jones", "2026-03-01", [fight("A", "B", "A", "SUB")]),
        event("UFC Fight Night: Smith vs. Jones", "2025-03-01", [fight("C", "D", "D", "SUB")]),
    ]
    upcoming = [{**event("UFC 335: Next", "2026-12-05", [fight("Eli Souza", "Fabio Dias")]), "starts_at": "2026-12-06T00:30:00+00:00"}]
    monkeypatch.setattr(service, "get_events", lambda: past)
    monkeypatch.setattr(service, "get_upcoming_events", lambda: upcoming)
    monkeypatch.setattr(service, "load_log", lambda: LOG)
    monkeypatch.setattr(service, "_cache", {})


def test_the_address_is_the_name_without_accents_or_punctuation():
    assert service.slugify("UFC 334: Gané vs. Hokit") == "ufc-334-gane-vs-hokit"
    assert service.slugify("UFC Fight Night: Cortes Acosta vs. Walker") == "ufc-fight-night-cortes-acosta-vs-walker"


def test_two_events_with_one_name_keep_the_plain_address_for_the_older_one(sources):
    slugs = service.event_slugs()
    assert slugs[("UFC Fight Night: Smith vs. Jones", "2025-03-01")] == "ufc-fight-night-smith-vs-jones"
    assert slugs[("UFC Fight Night: Smith vs. Jones", "2026-03-01")] == "ufc-fight-night-smith-vs-jones-2026-03-01"


def test_a_past_event_has_its_results_the_saved_picks_and_its_neighbours(sources):
    page = service.get_event_page("ufc-334-gane-vs-hokit")
    assert (page["status"], page["decided"], page["total"]) == ("past", 2, 2)
    assert [f["pick"]["correct"] for f in page["fights"]] == [True, False]  # matched whatever the corner order
    assert (page["picks_resolved"], page["picks_correct"]) == (2, 1)
    assert page["previous"]["slug"] == "ufc-fight-night-smith-vs-jones-2026-03-01"
    assert page["next"] == {"slug": "ufc-335-next", "name": "UFC 335: Next", "date": "2026-12-05"}


def test_an_announced_event_shows_the_pick_without_a_verdict(sources):
    page = service.get_event_page("ufc-335-next")
    assert page["status"] == "upcoming" and page["next"] is None
    assert page["starts_at"] == "2026-12-06T00:30:00+00:00"
    assert page["fights"][0]["pick"] == {"predicted_winner": "Fabio Dias", "confidence": 0.58, "correct": None}
    assert page["picks_resolved"] == 0


def test_renamed_card_keeps_its_old_address(sources, monkeypatch):
    card = event(
        "UFC Fight Night: Adesanya vs. Kopylov",
        "2026-12-05",
        [fight("Israel Adesanya", "Roman Kopylov", "Roman Kopylov", "U-DEC")],
    )
    monkeypatch.setattr(service, "get_events", lambda: [card])
    previous = service.get_event_page("ufc-fight-night-adesanya-vs-magomedov")
    canonical = service.get_event_page("ufc-fight-night-adesanya-vs-kopylov")
    assert previous == canonical
    assert canonical["slug"] == "ufc-fight-night-adesanya-vs-kopylov"
    assert canonical["fights"][0]["fighter_2"] == "Roman Kopylov"


def test_an_unknown_address_finds_nothing(sources):
    assert service.get_event_page("ufc-1-nothing") is None


def test_the_lists_carry_each_event_address(sources):
    listed = service.with_slugs(service.get_events())
    assert [event["slug"] for event in listed] == ["ufc-334-gane-vs-hokit", "ufc-fight-night-smith-vs-jones-2026-03-01", "ufc-fight-night-smith-vs-jones"]


def test_event_page_refreshes_an_undercard_change_without_a_new_slug(sources, monkeypatch):
    slug = "ufc-335-next"
    assert service.get_event_page(slug)["fights"][0]["fighter_2"] == "Fabio Dias"
    monkeypatch.setattr(service, "get_upcoming_events", lambda: [
        event("UFC 335: Next", "2026-12-05", [fight("Eli Souza", "Gabi Melo")]),
    ])
    assert service.get_event_page(slug)["fights"][0]["fighter_2"] == "Gabi Melo"


def test_partial_results_keep_remaining_announced_fights(sources, monkeypatch):
    announced = service.get_upcoming_events()[0]
    official = {**announced, "fights": [fight("Fabio Dias", "Eli Souza", "Eli Souza", "SUB")]}
    monkeypatch.setattr(service, "get_events", lambda: [official])
    monkeypatch.setattr(service, "get_upcoming_events", lambda: [
        {**announced, "fights": [*announced["fights"], fight("A", "B")]},
    ])
    page = service.get_event_page("ufc-335-next")
    assert (page["status"], page["decided"], page["total"]) == ("in_progress", 1, 2)
    assert [bout["outcome"] for bout in page["fights"]] == ["win", "pending"]
