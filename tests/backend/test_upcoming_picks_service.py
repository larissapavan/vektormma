from datetime import date

from backend.app.services import upcoming_picks_service as service

CARDS = [{"name": "UFC 999", "date": "2026-12-05", "fights": [{"fighter_1": "Ana Silva", "fighter_2": "Bia Costa", "weight_class": "Flyweight"}]}]
PICKS = [{"fighter_1": "Ana Silva", "fighter_2": "Bia Costa", "predicted_winner": "Ana Silva", "probability": 0.6}]


class Counter:
    def __init__(self, picks):
        self.calls, self.picks = 0, picks

    def __call__(self):
        self.calls += 1
        return self.picks


def test_the_picks_are_worked_out_once_and_then_remembered(tmp_path):
    compute = Counter(PICKS)
    path = tmp_path / "none.json"
    assert service.upcoming_picks("ufc", CARDS, compute, path) == PICKS
    assert service.upcoming_picks("ufc", CARDS, compute, path) == PICKS
    assert compute.calls == 1


def test_the_daily_file_answers_the_first_request_when_it_was_made_for_the_same_cards(tmp_path):
    path = service.write_snapshot({"ufc": (CARDS, PICKS)}, tmp_path / "picks.json")
    compute = Counter([])
    assert service.upcoming_picks("ufc", CARDS, compute, path) == PICKS
    assert compute.calls == 0


def test_a_card_that_changed_after_the_file_was_written_is_worked_out_again(tmp_path):
    path = service.write_snapshot({"ufc": (CARDS, PICKS)}, tmp_path / "picks.json")
    changed = [{**CARDS[0], "fights": [{"fighter_1": "Ana Silva", "fighter_2": "Cris Dias", "weight_class": "Flyweight"}]}]
    compute = Counter([{"predicted_winner": "Cris Dias"}])
    assert service.upcoming_picks("ufc", changed, compute, path) == [{"predicted_winner": "Cris Dias"}]
    assert compute.calls == 1


def test_the_signature_changes_with_the_day_and_the_model():
    today = service.signature(CARDS, date(2026, 11, 30), "model-a")
    assert service.signature(CARDS, date(2026, 11, 30), "model-a") == today
    assert service.signature(CARDS, date(2026, 12, 1), "model-a") != today  # ages and time since the last fight move
    assert service.signature(CARDS, date(2026, 11, 30), "model-b") != today


def test_each_organisation_keeps_its_own_list(tmp_path):
    path = service.write_snapshot({"ufc": (CARDS, PICKS), "pfl": ([], [])}, tmp_path / "picks.json")
    assert service.upcoming_picks("pfl", [], Counter([{"x": 1}]), path) == []
    assert service.upcoming_picks("one", [], Counter([{"x": 1}]), path) == [{"x": 1}]  # not in the file: worked out


def test_an_unreadable_file_is_ignored(tmp_path):
    path = tmp_path / "picks.json"
    path.write_text("{not json", encoding="utf-8")
    assert service.upcoming_picks("ufc", CARDS, Counter(PICKS), path) == PICKS
