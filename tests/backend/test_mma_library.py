from datetime import date, timedelta
from types import SimpleNamespace

import pandas as pd

from backend.app.routers import mma_library
from backend.app.services import mma_library as library
from src.ufc_predictor.event_time import venue_time_zone


def test_public_agenda_and_search(client):
    upcoming = client.get("/mma/agenda?limit=3").json()
    assert upcoming["total"] >= len(upcoming["events"])
    for event in upcoming["events"]:
        assert event["upcoming"]
        # The first three change at midnight. This guest event has no internal MMA card.
        if event["id"] == "mvp-paul-vs-doumbe-2026":
            assert event["path"] == event["source_url"] == library._MVP_DUBAI_SOURCE
        else:
            assert event["path"].startswith("/") and not event["path"].startswith("//")
    archive = client.get("/mma/agenda?upcoming=false&country=BR&org=ufc&limit=5").json()
    assert archive["events"]
    assert all(event["country"] == "BR" and not event["upcoming"] for event in archive["events"])
    assert client.get("/mma/agenda?org=unknown").status_code == 404
    names = client.get("/mma/search", params={"q": "Charles Oliveira", "kind": "fighter"}).json()["items"]
    assert names[0]["name"] == "Charles Oliveira"
    assert "fighter=Charles+Oliveira" in names[0]["path"]


def test_mvp_dubai_is_in_the_agenda_without_changing_the_pfl_archive(monkeypatch):
    lyon_card = {"slug": "pfl-lyon-2026", "name": "PFL Lyon", "date": "2026-12-19", "fights": []}
    monkeypatch.setattr(library, "get_org_upcoming_events", lambda _org: [lyon_card])
    upcoming = library.event_rows(True, organization="pfl")
    dubai = next(row for row in upcoming if row["id"] == "mvp-paul-vs-doumbe-2026")
    assert dubai["promotion_label"] == "MVP"
    assert dubai["date"] == "2026-12-24"
    assert dubai["path"] == dubai["source_url"]
    lyon = next(row for row in upcoming if row["id"] == "pfl-lyon-2026")
    assert lyon["org"] == "pfl" and "promotion_label" not in lyon
    assert all(row["id"] != dubai["id"] for row in library.event_rows(False, organization="pfl"))


def test_agenda_excludes_past_cards_before_paginating(client, monkeypatch):
    today = date.today()
    cards = [
        {"name": "Past card", "date": (today - timedelta(days=1)).isoformat()},
        {"name": "Today’s card", "date": today.isoformat()},
        {"name": "Future card", "date": (today + timedelta(days=1)).isoformat()},
        {"name": "Undated card", "date": None},
    ]
    monkeypatch.setattr(library, "event_rows", lambda upcoming, _market, **_: cards if upcoming else cards[:1])

    upcoming = client.get("/mma/agenda?limit=1").json()
    assert upcoming == {"events": [cards[1]], "total": 3}
    assert client.get("/mma/agenda?upcoming=false").json() == {"events": cards[:1], "total": 1}


def test_agenda_uses_the_venue_zone_or_the_selected_zone_for_date_filters(client, monkeypatch):
    venue = venue_time_zone("LDLC Arena, Lyon, France")
    assert venue == "Europe/Paris"
    assert venue_time_zone("Springfield, USA") is None
    card = {
        "name": "Test card", "date": "2099-01-02", "location": "Lyon, France",
        "starts_at": "2099-01-01T20:30:00-05:00", "venue_time_zone": venue,
    }
    monkeypatch.setattr(library, "event_rows", lambda _upcoming, _market, **_: [card])
    params = {"market": "BR", "start": "2099-01-02", "end": "2099-01-02"}

    assert client.get("/mma/agenda", params={**params, "time_zone": "venue"}).json()["events"] == [card]
    assert client.get("/mma/agenda", params={**params, "time_zone": "America/Sao_Paulo"}).json()["events"] == []
    assert client.get("/mma/agenda", params={**params, "time_zone": "Pacific/Unknown"}).status_code == 422


def test_nationality_finds_fighters_independently_of_the_host_country(client, monkeypatch):
    brazilian = {"fighter_1": "Ana Silva", "fighter_2": "Other Fighter", "winner": "Ana Silva"}
    other = {"fighter_1": "Someone Else", "fighter_2": "Other Fighter"}
    card = {"slug": "test-card", "name": "Test card", "date": date.today().isoformat(),
            "location": "Las Vegas, USA", "fights": [brazilian, other]}
    monkeypatch.setattr(library, "list_orgs", lambda: [SimpleNamespace(id="one")])
    monkeypatch.setattr(library, "get_upcoming_events", lambda: [card])
    monkeypatch.setattr(library, "get_events", lambda: [card])
    monkeypatch.setattr(library, "with_slugs", lambda events: events)
    monkeypatch.setattr(library, "get_org_upcoming_events", lambda _org: [card])
    monkeypatch.setattr(library, "get_org_events", lambda _org: [card])
    monkeypatch.setattr(library, "get_fighter_catalog", lambda: pd.DataFrame([
        {"name": "Ana Silva", "country_code": "us", "roster_country_codes": "us|br"},
    ]))
    monkeypatch.setattr(library, "get_org_fighters", lambda _org: [{"name": "Ana Silva", "country_code": "br"}])

    assert client.get("/mma/nationalities").json() == ["BR", "US"]
    upcoming = client.get("/mma/agenda?nationality=BR&country=US").json()
    assert {event["org"] for event in upcoming["events"]} == {"ufc", "one"}
    assert all([bout["matching"] for bout in event["matching_bouts"]] == [["Ana Silva"]] for event in upcoming["events"])
    assert client.get("/mma/agenda?nationality=BR&country=BR").json()["total"] == 0
    results = client.get("/mma/agenda?upcoming=false&nationality=BR&org=one").json()
    assert results["events"][0]["matching_bouts"][0]["winner"] == "Ana Silva"
    assert client.get("/mma/agenda?nationality=Brazil").status_code == 422


def test_favorites_are_private_and_export_is_premium(client, monkeypatch, tmp_path):
    monkeypatch.setenv("MEMBERSHIP_DB", str(tmp_path / "library.sqlite"))

    def account(request, required=False):
        return {"id": request.headers.get("x-user", "one"), "manual": request.headers.get("x-premium") == "1", "subscription_status": None}

    monkeypatch.setattr(mma_library, "member", account)
    favorite = {"kind": "fighter", "org": "ufc", "id": "Charles Oliveira", "saved": True}
    assert client.post("/mma/favorites", json=favorite).status_code == 200
    assert client.get("/mma/favorites", headers={"x-user": "two"}).json()["items"] == []
    response = client.get("/mma/favorites")
    assert response.headers["Cache-Control"] == "private, no-store"
    assert response.json()["items"][0]["name"] == "Charles Oliveira"
    assert client.get("/mma/favorite-alerts").json()["alerts"] == []
    assert client.post("/mma/favorite-alerts/acknowledge").status_code == 200
    assert client.post("/mma/favorites", json={**favorite, "saved": False}).status_code == 200
    assert client.get("/mma/favorites").json()["items"] == []
    assert client.get("/mma/export").status_code == 403
    export = client.get("/mma/export?org=ufc&country=BR", headers={"x-premium": "1"})
    assert export.status_code == 200
    assert "text/csv" in export.headers["content-type"]
    assert "org,name,date,location,country" in export.text


def test_only_confirmed_times_and_market_links_are_shown():
    entry = {"starts_at": "2026-12-12T19:00:00-08:00", "broadcasts": {"BR": "https://example.test/watch"}}
    assert library._schedule_details(entry, "BR") == {
        "starts_at": "2026-12-12T19:00:00-08:00", "broadcast_url": "https://example.test/watch",
    }
    assert library._schedule_details(entry, "US")["broadcast_url"] is None
    assert library._schedule_details({"starts_at": "2026-12-12T19:00:00"}, None)["starts_at"] is None
    assert library.csv_cell("=test") == "'=test"


def test_favorite_alerts_detect_matchup_and_schedule_changes():
    event = {"name": "Example card", "path": "/events/example", "date": "2030-05-18", "starts_at": None,
             "fighters": ["first fighter", "second fighter"]}
    before = {"example": event}
    changed = {"example": {**event, "fighters": ["first fighter", "new opponent"]}}
    assert library.favorite_changes(before, changed, {})[0]["kind"] == "card_changed"
    rescheduled = {"example": {**event, "date": "2030-05-25"}}
    assert library.favorite_changes(before, rescheduled, {})[0]["kind"] == "rescheduled"
    assert library.favorite_changes(before, {}, {"example": event})[0]["kind"] == "result"


def test_history_comparison_gates_results_and_filters_periods(client, monkeypatch):
    from backend.app.services import mma_library as source

    def account(request, required=False):
        return {"manual": request.headers.get("x-premium") == "1", "subscription_status": None}

    monkeypatch.setattr(mma_library, "member", account)
    monkeypatch.setattr(mma_library, "fighter_rows", lambda _org: [{"name": "Example"}])
    monkeypatch.setattr(source, "research_fights", lambda org, name: [
        {"date": "2021-01-01", "weight_class": "Lightweight", "result": "win", "method": "KO", "opponent": "One", "event_name": "A"},
        {"date": "2023-01-01", "weight_class": "Lightweight", "result": "win", "method": "SUB", "opponent": "Two", "event_name": "B"},
    ])
    payload = {
        "first": {"org": "ufc", "name": "Example"}, "second": {"org": "pfl", "name": "Example"},
        "first_end": "2022-01-01", "method": "submission",
    }
    assert client.post("/mma/research", json=payload).status_code == 403
    response = client.post("/mma/research", headers={"x-premium": "1"}, json=payload)
    assert response.status_code == 200
    first, second = response.json()["results"]
    assert first["wins"] == 0
    assert second["wins"] == 1
    assert response.json()["divisions"] == ["Lightweight"]


def test_search_common_fan_names_and_numbered_cards(client):
    for query, name in (("Do Bronx", "Charles Oliveira"), ("Volka", "Alexander Volkanovski")):
        assert client.get("/mma/search", params={"q": query, "kind": "fighter"}).json()["items"][0]["name"] == name
    cards = client.get("/mma/search", params={"q": "UFC335", "kind": "event"}).json()["items"]
    assert cards and all(card["name"].startswith("UFC 335") for card in cards)


def test_lineup_changes_include_removals_and_opponent_changes_alongside_rescheduling():
    event = {"name": "Example card", "path": "/events/example", "date": "2030-05-18", "starts_at": None,
             "fighters": ["fighter a", "fighter b"], "lineup": [["fighter a", "fighter b"]]}
    before = {"example": event}
    rescheduled = {"example": {**event, "date": "2030-05-25", "lineup": [["fighter a", "fighter c"]]}}
    assert [alert["kind"] for alert in library.favorite_changes(before, rescheduled, {})] == [
        "rescheduled", "opponent_changed",
    ]
    assert library.favorite_changes(before, {"example": {**event, "lineup": []}}, {})[0]["kind"] == "fight_removed"
    assert library.favorite_changes(before, {}, {}, {"example"})[0]["kind"] == "fight_removed"
    assert library.favorite_changes({"example": {**event, "lineup": []}}, before, {})[0]["kind"] == "fight_added"
    published = {"example": {**event, "name": "Fighter A wins", "winner": "Fighter A"}}
    assert library.favorite_changes(before, {}, published) == [
        {"kind": "result", "event": {"name": event["name"], "path": event["path"], "date": event["date"]}},
    ]



def test_numbered_ufc_card_rename_keeps_the_favorite_connected():
    before = {"ufc-335-a-vs-b": {"name": "UFC 335", "path": "/events/ufc-335-a-vs-b",
                               "date": "2030-05-18", "starts_at": None, "fighters": [], "lineup": [["a", "b"]]}}
    renamed = {**before["ufc-335-a-vs-b"], "id": "ufc-335-a-vs-c", "org": "ufc",
               "path": "/events/ufc-335-a-vs-c", "lineup": [["a", "c"]]}
    after = library.favorite_schedule("event", "ufc", "ufc-335-a-vs-b", [renamed])
    alerts = library.favorite_changes(before, after, {})
    assert [(alert["kind"], alert["event"]["path"]) for alert in alerts] == [
        ("opponent_changed", "/events/ufc-335-a-vs-c"),
    ]
