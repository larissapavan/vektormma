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
