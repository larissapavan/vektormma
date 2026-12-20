from scripts import competition


def test_scores_only_include_settled_logged_forecasts():
    row = dict(
        event_date="2026-01-02",
        logged_at="2026-01-01",
        winner="A",
        resolved_at="2026-01-03",
        correct="True",
        confidence="0.8",
        model="v1",
    )
    log = [
        row,
        {**row, "correct": "False"},
        {**row, "resolved_at": ""},
        {**row, "logged_at": "2026-01-05"},
    ]
    result = competition.forecast_scores(log, "2026-02-01")
    assert result["versions"][0][3:] == [2, 0.34, 0.9163]
    assert result["windows"] == []


def test_age_shift_uses_disjoint_periods(monkeypatch):
    earlier = {"day": "2025-01-01", "age": 30}
    recent = {"day": "2025-12-31", "age": 24}
    monkeypatch.setattr(
        competition, "histories", lambda: {"A": [earlier, recent] * 100}
    )
    assert competition.age_shift("2026-01-01") == [100, 100, 1.0]
