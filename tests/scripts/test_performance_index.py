from scripts.performance_index import WEIGHTS, shift, summarize


def test_index_window_and_minimum():
    row = ("2024-01-01", "Opponent", 0.5, 1, 0.5, 0.5, 0.5, 1)
    assert sum(WEIGHTS) == 100
    assert summarize([row] * 2) is None
    result = summarize([row] * 6)
    assert result[0] == 65
    assert len(result[2]) == 5


def test_distribution_shift():
    assert shift([0.5] * 59) is None
    assert shift([0.7] * 60) == 0
    assert shift([0.55] * 30 + [1] * 30) == 1
