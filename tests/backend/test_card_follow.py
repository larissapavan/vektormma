from backend.app.routers import card_follow
from backend.app.services import card_follow as service


def bout(first, second, *, probability=None, winner=None):
    return {
        "fighter_1": first, "fighter_2": second,
        "pick": {"predicted_winner": first, "confidence": probability} if probability is not None else None,
        "outcome": "win" if winner else "pending", "winner": winner,
    }


def test_free_access_and_private_original_snapshot(client, monkeypatch, tmp_path):
    event = {
        "slug": "ufc-test", "name": "UFC Test", "date": "2026-12-20", "status": "upcoming",
        "fights": [bout("A", "B", probability=0.58), bout("C", "D", probability=0.70), bout("F", "G", probability=0.55)],
    }
    monkeypatch.setenv("MEMBERSHIP_DB", str(tmp_path / "card.db"))
    monkeypatch.setattr(card_follow, "get_event_page", lambda slug, picks=None: event)
    monkeypatch.setattr(service, "load_cancelled_rows", lambda: [
        {"fighter_1": "C", "fighter_2": "D", "event_name": "UFC Test", "event_date": "2026-12-20", "reason": "injury"}
    ])

    def account(request, required=False):
        return {"id": request.headers.get("X-Account", "one"), "manual": request.headers.get("X-Premium") == "1", "subscription_status": None}

    monkeypatch.setattr(card_follow, "member", account)
    url = "/membership/cards/ufc-test"
    premium = {"X-Premium": "1"}
    assert client.get(url).json() == {"premium": False, "review": None}
    assert client.post(url, json={"following": True}).status_code == 403
    initial = client.post(url, json={"following": True}, headers=premium)
    assert initial.status_code == 200
    assert initial.headers["Cache-Control"] == "private, no-store"
    assert client.get("/membership/cards", headers=premium).json()["cards"][0]["slug"] == "ufc-test"
    assert client.get(url, headers={**premium, "X-Account": "another"}).json()["review"] is None

    event["fights"] = [bout("B", "A", probability=0.65), bout("C", "E", probability=0.77), bout("F", "G", winner="G")]
    review = client.post(url, json={"following": True}, headers=premium).json()["review"]
    first, cancelled, decided, replacement = review["fights"]
    assert first["prediction"] == {"winner": "A", "probability": 0.58}
    assert first["current_prediction"] == {"winner": "B", "probability": 0.65}
    assert first["change"] == "prediction"
    assert cancelled["change"] == "cancelled" and cancelled["reason"] == "injury"
    assert decided["prediction"]["winner"] == "F" and decided["winner"] == "G"
    assert client.get("/membership/cards", headers=premium).json()["cards"][0]["changes"] == 3
    assert replacement["replaces"] == {"fighter_1": "C", "fighter_2": "D"}
    assert client.post(url, json={"following": False}, headers=premium).json()["review"] is None
    assert client.get(url, headers=premium).json()["review"] is None
