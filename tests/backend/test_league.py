from datetime import datetime, timezone

import pytest
from fastapi import HTTPException

from backend.app.routers.league import Choice, validate


def test_deadline_and_matchup():
    now = datetime(2030, 1, 1, tzinfo=timezone.utc)
    card = dict(status="upcoming", starts_at="2030-01-01T01:00:00Z", date="2030-01-01",
                fights=[dict(fighter_1="B", fighter_2="A", outcome="pending")])
    pick = Choice(slug="event", a="A", b="B", winner="A")
    assert validate(card, pick, now) == ["A", "B"]
    for changes in [{"status": "in_progress"}, {"starts_at": None}, {"starts_at": now.isoformat()}]:
        with pytest.raises(HTTPException):
            validate({**card, **changes}, pick, now)
    pick.winner = "C"
    with pytest.raises(HTTPException):
        validate(card, pick, now)


def test_ranked_choices_are_private_until_settlement(client, monkeypatch, tmp_path):
    from backend.app.routers import league

    monkeypatch.setenv("MEMBERSHIP_DB", str(tmp_path / "league.db"))
    monkeypatch.setattr(league, "auth_ready", lambda: True)
    card = dict(slug="card", date="2099-01-01", starts_at="2099-01-01T10:00:00Z",
                status="upcoming", fights=[dict(fighter_1="B", fighter_2="A", outcome="pending")])
    monkeypatch.setattr(league, "get_event_page", lambda slug, picks=None: card)
    url = "/membership/league"
    choice = dict(slug="card", a="A", b="B", winner="A")
    assert client.post(url, json=choice).status_code == 401
    monkeypatch.setattr(league, "member", lambda request, required=False: {"id": "private-id"} if required else None)
    assert client.post(url, json=choice).status_code == 200
    assert client.post(url, json={**choice, "winner": "B"}).status_code == 200
    assert client.get(url).json() == {"enabled": True, "rows": [], "mine": []}
    card["fights"].append(dict(fighter_1="C", fighter_2="D", outcome="pending"))
    assert client.post(url, json=dict(slug="card", a="C", b="D", winner="D")).status_code == 200
    card["fights"][1].update(outcome="win", winner="C")
    card["status"] = "past"
    card["fights"][0].update(outcome="win", winner="B", pick={"correct": False})
    response = client.get(url)
    assert "private-id" not in response.text
    assert response.headers["cache-control"] == "private, no-store"
    assert [score["correct"] for score in response.json()["rows"]] == [False, True]
    assert response.json()["rows"][1:] == [{"player": "V-0001", "day": card["date"], "correct": True,
                                       "model": False, "own": False}]
    assert client.post(url, json=choice).status_code == 409
