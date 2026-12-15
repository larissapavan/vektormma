from scripts.tapology_review import candidate, evidence

LINK = '<a href="/fightcenter/fighters/123-ana">Ana Silva</a>'
PAGE = '<h1>Ana Silva</h1><p>Pro MMA Record: 12-3-1 (2 NC)</p><div>2026.12.12 <a href="/fightcenter/fighters/4-bia">Bia Sá</a> Decision</div>'


def test_search_only_accepts_one_unambiguous_tapology_link():
    assert candidate(LINK, "Ana Silva") == "/fightcenter/fighters/123-ana"
    assert not candidate(LINK + LINK.replace("123", "456"), "Ana Silva")
    assert not candidate(LINK.replace('href="/', 'href="https://example.org/'), "Ana Silva")


def test_record_requires_identity_date_and_opponent():
    assert evidence(PAGE, "Ana Silva", "Bia Sa", "2026-12-12")["record"] == [12, 3, 1, 2]
    assert not evidence(PAGE, "Ana Silva", "Bia Sa", "2026-12-11")
    assert not evidence(PAGE, "Ana Silva", "Bia Lima", "2026-12-12")
    assert not evidence(PAGE, "Bia Sa", "Ana Silva", "2026-12-12")


def test_conflicting_records_use_the_latest_mma_bout_only(monkeypatch):
    from datetime import date
    from scripts import tapology_review as tap

    monkeypatch.setattr(tap, "SOURCES", {"one": "one"})
    bout = dict(fighter_1="Ana", fighter_2="Bea", event_date="2025-07-07", method="KO")
    monkeypatch.setattr(tap, "rows", lambda _: [
        bout, dict(bout, event_date="2024-07-07"),
        dict(bout, discipline="Muay Thai", event_date="2026-07-06")
    ])
    report = {"missing_results": ["one|2026-07-06|Ana|Bea"], "record_conflicts": ["a"]}
    directory = {"a": {"names": {"one": "Ana"}}}
    assert tap.queue(report, date(2026, 7, 7), directory) == [("one", "2025-07-07", "Ana", "Bea")]
