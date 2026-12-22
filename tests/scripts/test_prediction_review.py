from scripts.prediction_review import review


def test_only_earliest_pre_event_pick_counts_and_reverse_pair_matches():
    pick = dict(
        event_date="2026-12-12",
        logged_at="2026-12-11",
        fighter_1="A",
        fighter_2="B",
        correct="True",
        confidence=".8",
    )
    card = dict(
        event_date="December 12, 2026",
        fighter_1="B",
        fighter_2="A",
        weight_class="Flyweight",
    )
    log = [
        pick,
        dict(pick, correct="False", logged_at="2026-12-10"),
        dict(pick, fighter_1="C", logged_at="2026-12-12"),
        dict(pick, fighter_2="D", correct=""),
    ]
    m = review(log, [card])["metrics"]
    assert (
        m["division/Flyweight"]
        == m["overall"]
        == {"n": 1, "accuracy": 0, "confidence": 0.8, "brier": 0.64}
    )
