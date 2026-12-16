import json
from pathlib import Path

import pytest

from backend.app.services.org_service import get_org_fighter_fights, get_org_fighters
from scripts.verify_org_results import INCIDENT_CARDS, check_results, expected_cards


def test_checkout_serves_the_51_results_and_the_fighter_histories(client):
    def get(url):
        response = client.get(url.removeprefix("http://api.test"))
        return response.status_code, response.text

    errors, evidence = check_results("http://api.test", "", pages=False, get=get)
    assert not errors, errors
    assert any("PFL MENA 12 — 8 results" in line for line in evidence)
    assert any("PFL Africa Kigali — 13 results" in line for line in evidence)
    assert any("PFL Dubai — 13 results" in line for line in evidence)
    assert any("PFL Africa Morocco — 10 results" in line for line in evidence)
    assert any("ONE Friday Fights 182 & The Inner Circle 42 — 14 results" in line for line in evidence)
    assert any("Jungle Fight 158 - Rio de Janeiro — 16 results" in line for line in evidence)
    assert sum("history has one matching bout" in line for line in evidence) == 4


def test_release_check_detects_a_stale_backend_and_a_stale_agenda(client):
    def get(url):
        path = url.removeprefix("http://api.test")
        response = client.get(path)
        if path == "/orgs/one/events":
            return 200, json.dumps([event for event in response.json() if event["slug"] not in INCIDENT_CARDS["one"]])
        if path == "/orgs/one/events/upcoming":
            return 200, json.dumps([{"slug": "one-174", "name": "ONE 174", "date": "2026-12-12"}])
        return response.status_code, response.text

    errors, _ = check_results("http://api.test", "", pages=False, get=get)
    assert any("one/one-friday-fights-182: 0/14" in problem for problem in errors)
    assert any("unconfirmed December date" in problem for problem in errors)


def test_one_results_keep_each_discipline(client):
    events = client.get("/orgs/one/events").json()
    card = next(event for event in events if event["slug"] == "one-friday-fights-182")
    assert sum(fight["discipline"] == "MMA" for fight in card["fights"]) == 3
    assert sum(fight["discipline"] == "Muay Thai" for fight in card["fights"]) == 8
    assert sum(fight["discipline"] == "Kickboxing" for fight in card["fights"]) == 3


@pytest.mark.parametrize("org", INCIDENT_CARDS)
def test_every_fighter_on_the_updated_cards_has_the_bout_once(org):
    profiles = {fighter["name"] for fighter in get_org_fighters(org)}
    cards = expected_cards(org)
    for slug in INCIDENT_CARDS[org]:
        for fight in cards[slug]:
            first, second = fight["fighter_1"], fight["fighter_2"]
            for name, opponent in ((first, second), (second, first)):
                assert name in profiles
                history = get_org_fighter_fights(org, name)
                bouts = [row for row in history if row["date"] == fight["event_date"] and row["opponent"] == opponent
                         and row["event_name"] == fight["event_name"] and row["discipline"] == (fight.get("discipline") or None)]
                assert len(bouts) == 1, (org, name, opponent, fight["event_name"])
                assert bouts[0]["result"] == ("win" if fight["winner"] == name else "loss")


def test_generated_pages_use_the_published_cards_as_results():
    orgs = json.loads(Path("frontend/src/seo/pages.json").read_text(encoding="utf-8"))["orgs"]
    for org in INCIDENT_CARDS:
        rows = list(expected_cards(org).values())[:2]
        names = {fights[0]["event_name"] for fights in rows}
        assert names <= {event["name"] for event in orgs[org]["results"]}
        assert not names & {event["name"] for event in orgs[org]["upcoming"]}
    assert not any(event["name"] == "ONE 174" and event["date"].startswith("2026-12") for event in orgs["one"]["upcoming"])


@pytest.mark.parametrize("route", ("events", "events?columns=true", "events/upcoming", "fighters"))
def test_changing_api_reads_require_cache_revalidation(client, route):
    response = client.get(f"/orgs/pfl/{route}")
    assert response.status_code == 200
    assert "must-revalidate" in response.headers["Cache-Control"]
    assert "CDN-Cache-Control" not in response.headers
