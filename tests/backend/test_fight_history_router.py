import pytest


@pytest.mark.parametrize(
    "fighter_name",
    [
        "Dustin Poirier",
        "Conor McGregor",
        "Sean O'Malley",
        "Jose Aldo",
        "Jon Jones",
    ],
)
def test_fighter_performance_known_fighters_return_200(client, fighter_name):
    response = client.get(f"/fighters/{fighter_name}/performance")
    assert response.status_code == 200
    body = response.json()

    assert body["fighter"] == fighter_name
    assert body["total_fights"] >= body["wins"] + body["losses"]
    assert sum(body["method_breakdown"].values()) == body["wins"]
    assert len(body["last_performances"]) <= 5
    # The timeline is the whole career, every organization: it holds all of the UFC fights counted above, and the others besides.
    timeline = body["career_timeline"]
    assert len(timeline) >= body["total_fights"]
    assert sum(1 for f in timeline if f.get("is_ufc", True)) >= body["total_fights"]
    dated = [f["date"] for f in body["career_timeline"] if f["date"]]
    assert dated == sorted(dated)

    years = [trend["year"] for trend in body["yearly_trends"]]
    assert years == sorted(years)
    assert sum(trend["fights"] for trend in body["yearly_trends"]) <= body["total_fights"]
    for trend in body["yearly_trends"]:
        if trend["win_rate"] is not None:
            assert 0.0 <= trend["win_rate"] <= 1.0
        if trend["finish_rate"] is not None:
            assert 0.0 <= trend["finish_rate"] <= 1.0


def test_fighter_performance_covers_entire_catalog(client):
    """Regression guard: every fighter in the catalog must resolve without error.

    Protects against the /fighters/{name}/performance endpoint silently
    failing for a subset of fighters (e.g. a stale or empty event_cards.csv).
    """
    fighters = client.get("/fighters").json()
    assert len(fighters) > 0

    failures = []
    for fighter in fighters:
        response = client.get(f"/fighters/{fighter['name']}/performance")
        if response.status_code != 200:
            failures.append((fighter["name"], response.status_code))

    assert not failures, f"{len(failures)} fighters failed /performance: {failures[:10]}"


def test_head_to_head_counts_real_meetings(client, two_fighter_names):
    fighter_a, fighter_b = two_fighter_names
    response = client.get("/head-to-head", params={"fighter_a": fighter_a, "fighter_b": fighter_b})
    assert response.status_code == 200
    body = response.json()

    assert body["fighter_a"] == fighter_a
    assert body["fighter_b"] == fighter_b
    total = body["fighter_a_wins"] + body["fighter_b_wins"] + body["no_contests"]
    assert total == len(body["meetings"])


def test_head_to_head_finds_real_network_connection_between_strangers(client):
    """Two fighters who never fought (different eras/divisions) should still resolve
    a real shortest path through actual common opponents, not just an empty result.
    """
    response = client.get(
        "/head-to-head", params={"fighter_a": "Khabib Nurmagomedov", "fighter_b": "Israel Adesanya"}
    )
    assert response.status_code == 200
    body = response.json()

    assert len(body["meetings"]) == 0
    assert body["degrees_of_separation"] is not None
    assert body["degrees_of_separation"] >= 1
    assert body["network_path"][0] == "Khabib Nurmagomedov"
    assert body["network_path"][-1] == "Israel Adesanya"
    assert len(body["network_path"]) == body["degrees_of_separation"] + 1


def test_head_to_head_reports_real_common_opponents(client):
    response = client.get("/head-to-head", params={"fighter_a": "Dustin Poirier", "fighter_b": "Islam Makhachev"})
    assert response.status_code == 200
    body = response.json()

    assert len(body["common_opponents"]) > 0
    for common in body["common_opponents"]:
        assert common["opponent"] not in ("Dustin Poirier", "Islam Makhachev")


def test_head_to_head_unknown_fighter_returns_404(client, two_fighter_names):
    _, fighter_b = two_fighter_names
    response = client.get("/head-to-head", params={"fighter_a": "Nobody Nonexistent", "fighter_b": fighter_b})
    assert response.status_code == 404


def test_fighter_performance_totals_are_consistent(client, two_fighter_names):
    fighter_a, _ = two_fighter_names
    response = client.get(f"/fighters/{fighter_a}/performance")
    assert response.status_code == 200
    body = response.json()

    assert body["fighter"] == fighter_a
    assert body["wins"] + body["losses"] <= body["total_fights"]
    assert sum(body["method_breakdown"].values()) == body["wins"]
    assert len(body["last_performances"]) <= 5


def test_fighter_performance_unknown_fighter_returns_404(client):
    response = client.get("/fighters/Nobody Nonexistent/performance")
    assert response.status_code == 404


def test_performance_fights_carry_the_details_needed_to_open_one(client):
    response = client.get("/fighters/Islam Makhachev/performance")
    assert response.status_code == 200
    fights = response.json()["career_timeline"]

    latest_title_fight = next(fight for fight in reversed(fights) if fight["title_fight"])
    assert latest_title_fight["winner"]
    assert latest_title_fight["referee"]
    assert latest_title_fight["num_rounds"] == 5
    assert latest_title_fight["fight_url"]
    assert latest_title_fight["opponent"]
    assert all("winner" in fight for fight in fights)


def test_opponents_list_everyone_the_fighter_has_faced_most_recent_first(client):
    response = client.get("/fighters/Georges St-Pierre/opponents")
    assert response.status_code == 200
    opponents = response.json()["opponents"]

    names = [opponent["name"] for opponent in opponents]
    assert len(names) == len(set(names))  # a rematch is one opponent met several times
    assert names[0] == "Michael Bisping"  # his last fight
    hughes = next(opponent for opponent in opponents if opponent["name"] == "Matt Hughes")
    assert hughes["fights"] == 3
    dates = [opponent["last_date"] for opponent in opponents]
    assert dates == sorted(dates, reverse=True)


def test_opponents_of_an_unknown_fighter_is_404(client):
    assert client.get("/fighters/Nobody Atall/opponents").status_code == 404


def test_a_bout_espn_spelled_differently_is_on_the_fighters_profile():
    """ESPN writes "Ko Seok-hyeon" where UFCStats writes "Seokhyeon Ko" (data/raw/name_aliases.csv): the bout belongs to the
    catalog's fighter, the result is read against the same name, and the opponent's side names him the catalog's way."""
    from backend.app.services.fight_history_service import get_fights_for_fighter

    ko = {fight["date"]: fight for fight in get_fights_for_fighter("Seokhyeon Ko")}
    assert ko["2026-11-07"]["opponent"] == "Wellington Turman" and ko["2026-11-07"]["result"] == "win"
    turman = {fight["date"]: fight for fight in get_fights_for_fighter("Wellington Turman")}
    assert turman["2026-11-07"]["opponent"] == "Seokhyeon Ko" and turman["2026-11-07"]["result"] == "loss"
    assert any(fight["opponent"] == "Alice Pereira" for fight in get_fights_for_fighter("Daria Zhelezniakova"))


def test_cached_career_totals_include_the_official_ufc_335_results(client):
    for fighter, pro, ufc in (
        ("Charles Oliveira", (37, 12, 1), (25, 12, 1)),
        ("Diego Lopes", (29, 8, 0), (8, 4, 0)),
    ):
        response = client.get(f"/fighters/{fighter}/performance")
        assert response.status_code == 200
        data = response.json()
        for key, expected in (("complete_record", pro), ("ufc_record", ufc)):
            record = data[key]
            assert all(record[field] >= minimum for field, minimum in zip(("wins", "losses", "nc"), expected))
            assert record["total"] == sum(record[field] for field in ("wins", "losses", "draws", "nc"))



def test_latest_card_is_reflected_once_in_records_and_removed_from_bookings():
    from backend.app.services.events_service import get_events
    from backend.app.services.fight_history_service import get_fighter_performance
    from backend.app.services.results_service import _outcome, _pair

    card = next(event for event in get_events() if event["date"] and any(_outcome(fight) != "pending" for fight in event["fights"]))
    for fight in card["fights"]:
        outcome = _outcome(fight)
        if outcome == "pending":
            continue
        for fighter, opponent in ((fight["fighter_1"], fight["fighter_2"]), (fight["fighter_2"], fight["fighter_1"])):
            performance = get_fighter_performance(fighter)
            key = _pair(fighter, opponent)
            history = [
                row for row in performance["career_timeline"]
                if row["date"] == card["date"] and row.get("is_ufc", True) and _pair(fighter, row["opponent"]) == key
            ]
            assert len(history) == 1, (fighter, card["name"], history)
            if outcome == "win":
                assert history[0]["result"] == ("win" if fight["winner"] == fighter else "loss")
            assert all(
                bout["event_date"] != card["date"] or _pair(fighter, bout["opponent"]) != key
                for bout in performance["upcoming_fights"]
            ), (fighter, card["name"])
            for field in ("ufc_record", "complete_record"):
                record = performance[field]
                assert record["total"] == sum(record[name] for name in ("wins", "losses", "draws", "nc"))
                if outcome == "win":
                    assert record["wins" if history[0]["result"] == "win" else "losses"] >= 1
