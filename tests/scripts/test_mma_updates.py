from scripts.mma_updates import audit, observe


def test_rank_changes():
    history = {}
    for day, rank in [("01", "4"), ("02", "4"), ("03", "3")]:
        observe(history, "A", rank, day)
    assert history["A"] == [["01", "4"], ["03", "3"]]


def test_audit_flags_stale_record_and_missing_photo():
    people = {"A": dict(status="active", wins="0", losses="0", last_fight="2026-01-02")}
    fight = dict(fighter_1="A", fighter_2="B", winner="A", event_date="2026-01-03")
    assert audit([fight], people, set()) == dict(record=1, profile=1, photo=1, stale=1)
    assert audit([dict(fight, winner="X")], {}, set()) == dict(winner=1)


def test_post_card_grace_period_and_cancellations():
    from scripts.mma_updates import check_bookings

    expected = {"ufc|2026-12-12|A|B": "UFC"}
    assert check_bookings(expected, set(), set(), "2026-12-13") == (expected, [])
    assert check_bookings(expected, set(), set(), "2026-12-14")[1] == list(expected)
    assert check_bookings(
        expected, {("ufc", "2026-12-13", "A", "B")}, set(), "2026-12-14"
    ) == ({}, [])
    assert check_bookings(
        expected, set(), {("ufc", "2026-12-12", "A", "B")}, "2026-12-14"
    ) == ({}, [])


def test_possible_duplicate_profiles_are_reported_not_merged():
    from scripts.mma_updates import profile_issues

    people = {
        "a": {"names": {"one": "José"}},
        "b": {
            "names": {"ufc": "Jose"},
            "records": [
                {"wins": 2, "checked": "2026-01-01"},
                {"wins": 3, "checked": "2026-01-01"},
            ],
        },
    }
    assert profile_issues(people) == {
        "possible_duplicates": [["a", "b"]],
        "record_conflicts": ["b"],
    }


def test_roster_watch_compares_ids_not_names_or_missing_rows():
    from scripts.mma_updates import roster_delta
    before = {"a": ["Alex", "active"], "b": ["Alex", "active"], "c": ["Kim", "former"]}
    after = {"a": ["Alex", "former"], "c": ["Kim", "active"], "d": ["Sam", "active"]}
    assert not roster_delta({}, after)
    assert roster_delta(before, after) == [
        ["Alex", "active", "former", "a"], ["Kim", "former", "active", "c"], ["Sam", None, "active", "d"]
    ]


def test_first_seen_past_card_is_flagged_but_not_promoted_as_upcoming(tmp_path, monkeypatch):
    import json
    from scripts import mma_updates as mma

    monkeypatch.setattr(mma, "RAW", tmp_path)
    monkeypatch.setattr(mma, "PUBLIC", tmp_path)
    monkeypatch.setattr(mma, "SOURCES", {"jungle-fight": "sherdog_orgs"})
    monkeypatch.setenv("RUNNER_TEMP", str(tmp_path))
    monkeypatch.setenv("GITHUB_STEP_SUMMARY", str(tmp_path / "summary"))
    for name in ["refresh_status", "profiles"]:
        (tmp_path / f"{name}.json").write_text("{}")
    folder = tmp_path / "jungle-fight"
    folder.mkdir()
    (folder / "fights.csv").write_text(
        "event_name,event_date,fighter_1,fighter_2,method,winner\n"
        "Card,2026-12-12,A,B,,\n"
    )
    mma.generate("2026-12-15")
    data = json.loads((tmp_path / "mma-updates.json").read_text())
    assert data["review"]["jungle-fight"]["pending"] == 1
    assert not data["feed"]
    (folder / "fights.csv").write_text(
        "event_name,event_date,fighter_1,fighter_2,method,winner\n"
        "Card,2026-12-12,A,B,SUB,A\n"
    )
    mma.generate("2026-12-16")
    assert not json.loads((tmp_path / "mma-review.json").read_text())["missing_results"]
