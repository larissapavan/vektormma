from scripts.explorer import age, duration, score, update
from scripts.market_archive import opening


def test_rating_uses_pre_bout_strength_and_neutral_striking():
    assert update(1500, 1500, 1) == 1516
    assert update(1500, 1700, 1) > 1516
    assert score(1500, [0, 1], 0.5) == 1500
    assert score(1500, [1], 0.75) == 1545


def test_record_filters_require_valid_clocks_and_birthdays():
    assert duration({"time": "1:02", "round": "2.0"}) == 362
    assert duration({"time": "5:50", "round": "1"}) is None
    assert age("1994-03-05", "2024-03-04") == 29


def test_prices_require_both_athlete_ids_and_opening_lines():
    def line(i, price):
        return {
            "athlete": {"$ref": f"https://espn.com/athletes/{i}?lang=en"},
            "open": {"moneyLine": {"decimal": price}},
        }

    item = {
        "provider": {"name": "DraftKings"},
        "homeAthleteOdds": line(1, 1.5),
        "awayAthleteOdds": line(2, 2.6),
    }
    assert opening(item, {"1": "A", "2": "B"}) == {"A": 1.5, "B": 2.6}
    assert not opening(item, {"1": "A", "3": "B"})
