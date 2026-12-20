import json
from datetime import date

from scripts.check_result_delays import check_delays


def test_alert_names_the_event_and_distinguishes_source_from_publication(tmp_path):
    day = "2026-12-12"
    (tmp_path / "mma_checks.json").write_text(json.dumps({"expected": {
        f"one|{day}|A|B": "ONE Test",
        f"one|{day}|C|D": "ONE Test",
        f"ufc|{day}|X|Y": "Cancelled card",
        "one|2026-12-14|M|N": "Still within grace",
    }}))
    (tmp_path / "one").mkdir()
    (tmp_path / "one/fights.csv").write_text(f"event_date,fighter_1,fighter_2,winner,method\n{day},C,D,C,SUB\n")
    (tmp_path / "cancelled_fights.csv").write_text(f"event_date,fighter_1,fighter_2\n{day},X,Y\n")
    today = date(2026, 12, 15)
    problems = check_delays(raw=tmp_path, today=today, get=lambda _: (200, '{"events": []}'))
    assert len(problems) == 2
    assert problems[0].startswith(f"public API publication: ONE Test (one, {day})")
    assert problems[1].startswith(f"source refresh: ONE Test (one, {day})")

    bouts = [{"fighter_1": a, "fighter_2": b, "outcome": "win"} for a, b in (("A", "B"), ("C", "D"))]
    response = json.dumps({"events": [{"org_id": "one", "date": day, "fights": bouts}]})
    assert check_delays(raw=tmp_path, today=today, get=lambda _: (200, response)) == []


def test_reviewed_one_replacement_requires_actual_result_on_live_site(tmp_path):
    old = "one|2026-12-18|Aliff Sor.Dechapan|Prajanchai PK Saenchai"
    (tmp_path / "mma_checks.json").write_text(json.dumps({"expected": {old: "ONE 183"}}))
    (tmp_path / "one").mkdir()
    (tmp_path / "one/fights.csv").write_text(
        "event_date,fighter_1,fighter_2,winner,method\n"
        "2026-12-18,Aliff Sor.Dechapan,Abdallah Ondash,Abdallah Ondash,U-DEC\n"
    )
    today = date(2026, 12, 20)
    problems = check_delays(raw=tmp_path, today=today, get=lambda _: (200, '{"events": []}'))
    assert len(problems) == 1 and problems[0].startswith("public API publication:")
    fight = {"fighter_1": "Aliff Sor.Dechapan", "fighter_2": "Abdallah Ondash", "outcome": "win"}
    response = json.dumps({"events": [{"org_id": "one", "date": "2026-12-18", "fights": [fight]}]})
    assert check_delays(raw=tmp_path, today=today, get=lambda _: (200, response)) == []
