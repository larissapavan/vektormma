from datetime import date

import pytest

from scripts import scrape_espn as espn


def competitor(athlete_id, name, order, winner=False, record="10-2-0"):
    return {
        "id": str(athlete_id), "order": order, "winner": winner,
        "athlete": {"displayName": name}, "records": [{"summary": record}],
    }


def competition(comp_id, wc, a, b, completed=True, winner=None, period=3, clock="5:00"):
    return {
        "id": str(comp_id), "type": {"abbreviation": wc},
        "competitors": [
            competitor(*a, order=1, winner=winner == 0), competitor(*b, order=2, winner=winner == 1)
        ],
        "status": {"period": period, "displayClock": clock, "type": {"completed": completed}},
    }


def payload(name="UFC 999: Alpha vs. Beta", day="2026-11-07T20:00Z", comps=None, country="USA"):
    return {
        "events": [
            {
                "id": "1", "name": name, "date": day,
                "venues": [{"address": {"city": "Las Vegas", "state": "NV", "country": country}}],
                "competitions": comps or [],
            }
        ]
    }


def empty_tables(**overrides):
    base = dict(cards=[], fights=[], events=[], upcoming=[], fighters=[], career=[])
    base.update(overrides)
    return espn.Tables(**base)


def fighter_row(first, last, wins, losses, url="http://ufcstats.com/fighter-details/x"):
    return {"first_name": first, "last_name": last, "wins": str(wins), "losses": str(losses), "draws": "0", "fighter_url": url}


def no_result(event, bout):
    return ("KO/TKO", "Punches")


# --------------------------------------------------------------------------- pure helpers


def test_name_key_ignores_accents_case_and_order():
    assert espn.name_key("Zhang Tiequan") == espn.name_key("Tiequan Zhang")
    assert espn.name_key("Jiří Procházka") == espn.name_key("jiri prochazka")
    assert espn.ascii_name("Mantas Kondratavičius") == "Mantas Kondratavicius"


@pytest.mark.parametrize(
    ("raw", "expected"),
    [("W Strawweight", "Women's Strawweight"), ("Catchweight", "Catch Weight"), ("Lightweight", "Lightweight"), ("", "")],
)
def test_map_weight_class(raw, expected):
    assert espn.map_weight_class(raw) == expected


@pytest.mark.parametrize(
    ("result", "expected"),
    [
        ({"name": "kotko", "displayName": "KO/TKO", "displayDescription": "Punches"}, ("KO/TKO", "Punches")),
        ({"name": "submission", "displayDescription": "Arm Triangle"}, ("SUB", "Arm Triangle")),
        ({"name": "decision---unanimous"}, ("U-DEC", "")),
        ({"name": "decision---split"}, ("S-DEC", "")),
        ({"name": "decision---majority"}, ("M-DEC", "")),
        ({"name": "no-contest"}, ("NC", "")),
        ({"name": "tko---doctors-stoppage", "displayName": "TKO - Doctor's Stoppage"}, ("KO/TKO", "Doctor's Stoppage")),
        (None, ("", "")),
    ],
)
def test_map_result(result, expected):
    assert espn.map_result(result) == expected


def test_officials_and_scorecards_ignore_placeholders_and_bad_scores():
    referee, judges = espn.parse_officials({
        "items": [
            {"id": "1", "firstName": "Jerin", "lastName": "Valel", "position": {"name": "Referee"}, "order": 0},
            {"id": "2", "firstName": "Eric", "lastName": "Colon", "position": {"name": "Judge"}, "order": 1},
            {"id": "3", "firstName": "Judge", "lastName": "1", "position": {"name": "Judge"}, "order": 2},
            "not-a-judge",
        ]
    })
    assert referee == "Jerin Valel"
    assert judges == [("2", "Eric Colon")]
    scores = espn.parse_judge_scores({
        "items": [{"linescores": [
            {"value": 29, "official": {"$ref": "http://x/officials/2?lang=en"}},
            {"value": 99, "official": {"id": "9"}},
            {"value": "nope", "official": {"id": "2"}},
        ]}]
    })
    assert scores == {"2": 29}
    assert espn.format_scorecards(judges, {"2": 28}, {"2": 29}) == "Eric Colon 28 - 29."
    assert espn.format_scorecards(judges, {}, {"2": 29}) == ""
    assert espn.parse_officials(None) == ("", [])
    assert espn.scheduled_rounds({"format": {"regulation": {"periods": 5}}}) == "5"
    assert espn.scheduled_rounds({"format": {"regulation": {"periods": 12}}}) == ""
    assert espn.clean_clock("4:19") == "4:19" and espn.clean_clock("tomorrow") == ""


def test_format_location_expands_us_states_and_skips_state_abroad():
    assert espn.format_location({"address": {"city": "Las Vegas", "state": "NV", "country": "USA"}}) == "Las Vegas, Nevada, USA"
    assert espn.format_location({"address": {"city": "Doha", "state": "", "country": "Qatar"}}) == "Doha, Qatar"


def test_same_pair_tolerates_spelling_variants_but_not_other_opponents():
    assert espn.same_pair("Cody Chovancek", "SuYoung You", "Cody Chovancek", "You Su-young")
    assert espn.same_pair("Ilimbek Akylbek", "Mahammadali Osmanli", "Mehemmedeli Osmanli", "Ilimbek Akylbek Uulu")
    assert not espn.same_pair("Julien Leblanc", "Gilbert Urbina", "Julien LeBlanc", "Nick Galanti")


# --------------------------------------------------------------------------- scoreboard parsing


def test_parse_scoreboard_skips_tba_and_contender_series_and_reads_winner():
    comps = [
        competition(10, "Lightweight", (1, "Alpha One"), (2, "Beta Two"), winner=1),
        competition(11, "Welterweight", (3, "Gamma Three"), (4, "TBA"), completed=False),
    ]
    events = espn.parse_scoreboard(payload(comps=comps))
    assert len(events) == 1 and len(events[0].bouts) == 1
    bout = events[0].bouts[0]
    assert bout.winner_index == 1 and bout.fighters[0].record == (10, 2, 0)
    assert espn.parse_scoreboard(payload(name="Dana White's Contender Series: Season 10, Week 1", comps=comps)) == []


def test_scoreboard_keeps_confirmed_card_times_and_rejects_placeholders():
    early = competition(10, "Lightweight", (1, "Alpha One"), (2, "Beta Two"), completed=False)
    late = competition(11, "Lightweight", (3, "Gamma Three"), (4, "Delta Four"), completed=False)
    early["startDate"] = "2026-11-07T23:00:00Z"
    late["startDate"] = "2026-11-08T01:00:00Z"
    raw = payload(comps=[early, late])
    assert espn.parse_scoreboard(raw)[0].starts_at == "2026-11-07T23:00:00+00:00"
    raw["events"][0]["timeValid"] = False
    assert not espn.parse_scoreboard(raw)[0].starts_at


def test_event_day_shifts_early_utc_start_in_the_americas_only():
    assert espn.event_day("2026-10-04T02:00Z", {"address": {"country": "USA"}}) == date(2026, 10, 3)
    assert espn.event_day("2026-10-04T02:00Z", {"address": {"country": "Australia"}}) == date(2026, 10, 4)


# --------------------------------------------------------------------------- completed events


def completed_event():
    comps = [competition(10, "Lightweight", (1, "Alpha One"), (2, "Beta Two"), winner=1, period=2, clock="3:15")]
    return espn.parse_scoreboard(payload(comps=comps))[0]


def test_sync_completed_event_keeps_the_announced_order_and_is_idempotent():
    tables = empty_tables(
        fighters=[fighter_row("Alpha", "One", 10, 2), fighter_row("Beta", "Two", 11, 1)],
        upcoming=[{
            "event_name": "UFC 999: Alpha vs. Beta", "event_date": "November 07, 2026",
            "event_url": "http://ufcstats.com/event-details/abc", "fight_url": "http://ufcstats.com/fight-details/1",
            "fighter_1": "Alpha One", "fighter_2": "Beta Two",
        }],
    )
    report = espn.Report()
    catalog = espn.Catalog(tables.fighters)
    espn.sync_completed_event(completed_event(), tables, catalog, no_result, report)

    row = tables.cards[0]
    assert (row["fighter_1"], row["fighter_2"], row["winner"]) == ("Alpha One", "Beta Two", "Beta Two")
    assert (row["method"], row["method_detail"], row["round"], row["time"]) == ("KO/TKO", "Punches", "2.0", "3:15")
    assert row["event_url"] == "http://ufcstats.com/event-details/abc"
    assert row["fight_url"] == "http://ufcstats.com/fight-details/1"
    assert tables.fights[0]["fight_url"] == "http://ufcstats.com/fight-details/1"
    assert tables.details[0]["referee"] == "" and tables.details[0]["result"] == "KO/TKO"
    assert tables.details[0]["result_details"] == "Punches"
    assert tables.events[0]["event_url"] == "http://ufcstats.com/event-details/abc"
    assert tables.upcoming == []

    espn.sync_completed_event(completed_event(), tables, catalog, no_result, espn.Report())
    assert len(tables.cards) == 1 and len(tables.fights) == 1 and len(tables.events) == 1
    assert len(tables.details) == 1


def test_sync_completed_event_only_adds_missing_bouts_to_an_existing_event():
    existing = {
        "event_name": "UFC 999: Alpha vs. Beta", "event_date": "November 07, 2026", "location": "Las Vegas, Nevada, USA",
        "event_url": "http://ufcstats.com/event-details/abc", "fight_url": "http://ufcstats.com/fight-details/1",
        "fighter_1": "Beta Two", "fighter_2": "Alpha One", "winner": "Beta Two",
    }
    tables = empty_tables(cards=[existing])
    comps = [
        competition(10, "Lightweight", (1, "Alpha One"), (2, "Beta Two"), winner=1),
        competition(11, "Welterweight", (3, "Gamma Three"), (4, "Delta Four"), winner=0),
    ]
    event = espn.parse_scoreboard(payload(comps=comps))[0]
    report = espn.Report()
    espn.sync_completed_event(event, tables, espn.Catalog([]), no_result, report)

    assert len(tables.cards) == 2 and report.bouts_added == 1
    assert tables.cards[1]["event_url"] == "http://ufcstats.com/event-details/abc"
    assert tables.events == []


def test_sync_completed_no_contest_preserves_the_saved_reason():
    existing = {
        "event_name": "UFC 999: Alpha vs. Beta", "event_date": "November 07, 2026",
        "fighter_1": "Alpha One", "fighter_2": "Beta Two", "winner": "",
        "method": "NC", "method_detail": "Accidental foul",
    }
    event = completed_event()
    event.bouts[0].winner_index = None
    tables = empty_tables(cards=[existing])

    for _ in range(2):
        espn.sync_completed_event(
            event, tables, espn.Catalog([]), lambda *_: espn.map_result({"name": "no-contest"}), espn.Report()
        )

    assert len(tables.cards) == len(tables.fights) == len(tables.details) == 1
    assert (existing["winner"], existing["method"], existing["method_detail"]) == ("", "NC", "Accidental foul")
    assert tables.details[0]["result"] == "No Contest"


def test_completed_event_with_an_incomplete_feed_keeps_the_ufc_result():
    existing = {field: "" for field in espn.EVENT_CARD_FIELDS}
    existing.update(
        event_name="UFC 999: Alpha vs. Beta", event_date="November 07, 2026",
        fighter_1="Alpha One", fighter_2="Beta Two", winner="Alpha One", method="SUB", round="2", time="1:00",
    )
    before = existing.copy()
    event = completed_event()
    event.bouts[0].winner_index = None
    tables = empty_tables(cards=[existing])
    report = espn.Report()

    espn.sync_completed_event(event, tables, espn.Catalog([]), no_result, report)

    assert tables.cards == [before]
    assert any("kept the published result" in entry for entry in report.detail_skipped)


def test_decision_scorecards_use_the_announced_corner_order():
    def detail(event, bout):
        return espn.BoutDetail(
            method="U-DEC", referee="Jerin Valel", num_rounds="3", result="Decision - Unanimous",
            judges=[("2", "Eric Colon"), ("9", "Missing Card")],
            scores={"1": {"2": 28}, "2": {"2": 29}},
        )

    tables = empty_tables(upcoming=[{
        "event_name": "UFC 999: Alpha vs. Beta", "event_date": "November 07, 2026",
        "fight_url": "http://ufcstats.com/fight-details/9", "fighter_1": "Alpha One", "fighter_2": "Beta Two",
    }])
    espn.sync_completed_event(completed_event(), tables, espn.Catalog([]), detail, espn.Report())
    saved = tables.details[0]
    assert saved["referee"] == "Jerin Valel"
    assert saved["result"] == "Decision - Unanimous"
    assert saved["result_details"] == "Eric Colon 28 - 29."
    assert saved["num_rounds"] == "3"


def test_an_announced_title_bout_keeps_its_title_flag_once_it_has_a_result():
    def detail(event, bout):
        return espn.BoutDetail(method="SUB", method_detail="Rear Naked Choke", referee="Blake Grice", num_rounds="5", result="Submission")

    tables = empty_tables(upcoming=[{
        "event_name": "UFC 999: Alpha vs. Beta", "event_date": "November 07, 2026",
        "fight_url": "http://ufcstats.com/fight-details/9", "fighter_1": "Alpha One", "fighter_2": "Beta Two", "title_fight": "True",
    }])
    espn.sync_completed_event(completed_event(), tables, espn.Catalog([]), detail, espn.Report())
    assert tables.details[0]["title_fight"] == "True"


def test_a_fight_without_a_stats_url_still_stores_the_referee():
    tables = empty_tables(upcoming=[{
        "event_name": "UFC 999: Alpha vs. Beta", "event_date": "November 07, 2026",
        "fight_url": "", "fighter_1": "Alpha One", "fighter_2": "Beta Two",
    }])

    def detail(event, bout):
        return espn.BoutDetail(method="KO/TKO", method_detail="Knee", referee="Marc Goddard", result="KO/TKO")

    espn.sync_completed_event(completed_event(), tables, espn.Catalog([]), detail, espn.Report())
    assert tables.cards[0]["fight_url"] == "https://www.espn.com/mma/fightcenter/_/id/10"
    assert tables.details[0]["referee"] == "Marc Goddard"
    assert tables.details[0]["result_details"] == "Knee"

    espn.sync_completed_event(completed_event(), tables, espn.Catalog([]), detail, espn.Report())
    assert len(tables.cards) == 1 and len(tables.details) == 1


def test_a_bad_bout_payload_does_not_drop_the_announced_fight():
    tables = empty_tables(upcoming=[{
        "event_name": "UFC 999: Alpha vs. Beta", "event_date": "November 07, 2026",
        "fight_url": "http://ufcstats.com/fight-details/9", "fighter_1": "Alpha One", "fighter_2": "Beta Two",
    }])

    def boom(event, bout):
        raise ValueError("unexpected shape")

    report = espn.Report()
    espn.sync_completed_event(completed_event(), tables, espn.Catalog([]), boom, report)
    assert tables.cards == []
    assert tables.upcoming[0]["fight_url"] == "http://ufcstats.com/fight-details/9"
    assert report.detail_skipped


# --------------------------------------------------------------------------- upcoming events


def test_sync_upcoming_event_keeps_ufcstats_rows_adds_new_and_drops_only_conflicts():
    meta = {"event_name": "UFC 999: Alpha vs. Beta", "event_date": "November 07, 2026", "location": "Las Vegas, Nevada, USA", "event_url": "http://ufcstats.com/event-details/abc"}
    kept = {**meta, "fight_url": "http://ufcstats.com/fight-details/1", "fighter_1": "Alpha One", "fighter_2": "Beta Two", "weight_class": "Lightweight"}
    stale = {**meta, "fight_url": "http://ufcstats.com/fight-details/2", "fighter_1": "Gamma Three", "fighter_2": "Old Rival", "weight_class": "Welterweight"}
    extra = {**meta, "fight_url": "http://ufcstats.com/fight-details/3", "fighter_1": "Solo Fighter", "fighter_2": "Other Solo", "weight_class": "Flyweight"}
    tables = empty_tables(upcoming=[kept, stale, extra])
    comps = [
        competition(10, "Lightweight", (1, "Alpha One"), (2, "Beta Two"), completed=False),
        competition(11, "Welterweight", (3, "Gamma Three"), (4, "Brand Opponent"), completed=False),
    ]
    event = espn.parse_scoreboard(payload(comps=comps))[0]
    report = espn.Report()
    espn.sync_upcoming_event(event, tables, espn.Catalog([]), report)

    pairs = [(r["fighter_1"], r["fighter_2"], r["fight_url"]) for r in tables.upcoming]
    assert ("Alpha One", "Beta Two", "http://ufcstats.com/fight-details/1") in pairs
    assert ("Gamma Three", "Brand Opponent", "") in pairs
    assert ("Solo Fighter", "Other Solo", "http://ufcstats.com/fight-details/3") in pairs
    assert not any(p[1] == "Old Rival" for p in pairs)
    assert report.upcoming_bouts_added == 1 and len(report.upcoming_bouts_dropped) == 1


def test_bouts_espn_does_not_list_yet_stay_on_the_undercard():
    meta = {"event_name": "UFC 999: Alpha vs. Beta", "event_date": "November 07, 2026", "location": "Las Vegas, Nevada, USA", "event_url": ""}
    prelim = {**meta, "fight_url": "", "fighter_1": "Solo Fighter", "fighter_2": "Other Solo", "weight_class": "Flyweight"}
    tables = empty_tables(upcoming=[prelim])
    comps = [
        competition(10, "Welterweight", (3, "Gamma Three"), (4, "Delta Four"), completed=False),
        competition(11, "Lightweight", (1, "Alpha One"), (2, "Beta Two"), completed=False),
    ]
    espn.sync_upcoming_event(espn.parse_scoreboard(payload(comps=comps))[0], tables, espn.Catalog([]), espn.Report())
    assert [r["fighter_1"] for r in tables.upcoming] == ["Solo Fighter", "Gamma Three", "Alpha One"]


def test_a_bout_on_two_cards_stays_only_on_the_later_one():
    old = {"event_name": "UFC 335", "event_date": "December 12, 2026", "fighter_1": "Joe Pyfer", "fighter_2": "Bo Nickal"}
    other = {**old, "fighter_1": "Brandon Moreno", "fighter_2": "Charles Johnson"}
    new = {"event_name": "UFC Fight Night: Pyfer vs. Nickal", "event_date": "February 13, 2027", "fighter_1": "Joe Pyfer", "fighter_2": "Bo Nickal"}
    tables = empty_tables(upcoming=[old, other, new])
    report = espn.Report()
    espn.drop_moved_bouts(tables, report)
    assert tables.upcoming == [other, new]
    assert len(report.upcoming_bouts_dropped) == 1


def test_prune_upcoming_removes_events_espn_no_longer_lists():
    row = {"event_name": "UFC Fight Night 295", "event_date": "November 28, 2026", "fighter_1": "A One", "fighter_2": "B Two"}
    tables = empty_tables(upcoming=[row])
    report = espn.Report()
    espn.prune_upcoming([], tables, date(2026, 10, 1), date(2027, 1, 1), report)
    assert tables.upcoming == [] and report.upcoming_events_pruned


# --------------------------------------------------------------------------- catalog / fighters


def test_catalog_matches_exact_fuzzy_and_flags_homonyms():
    catalog = espn.Catalog(
        [
            fighter_row("Jose", "Delgado", 12, 2, "u1"),
            fighter_row("Michael", "Aswell Jr.", 11, 5, "u2"),
            fighter_row("Anthony", "Romero", 8, 0, "u3"),
        ]
    )
    assert catalog.find(espn.EspnFighter("1", "Jose Delgado", (12, 2, 0))) [1] == "exact"
    assert catalog.find(espn.EspnFighter("2", "Jose Miguel Delgado", (13, 2, 0))) [1] == "fuzzy"
    assert catalog.find(espn.EspnFighter("3", "Michael Aswell", (12, 5, 0))) [1] == "fuzzy"
    assert catalog.find(espn.EspnFighter("4", "Anthony Romero", (12, 3, 0))) [1] == "ambiguous"
    assert catalog.find(espn.EspnFighter("5", "Brand New", (1, 0, 0))) [1] == "new"


def test_create_fighter_builds_fighters_and_career_rows_from_the_espn_profile():
    tables = empty_tables()
    catalog = espn.Catalog(tables.fighters, tables.career)
    athlete = {
        "firstName": "Roberto", "lastName": "Soldić", "displayHeight": "5' 11\"", "displayWeight": "170 lbs",
        "reach": 73, "stance": {"text": "Southpaw"}, "dateOfBirth": "1994-11-02T08:00Z", "slug": "roberto-soldic",
    }
    report = espn.Report()
    espn.create_fighter(espn.EspnFighter("4274796", "Roberto Soldic", (22, 4, 0)), tables, catalog, lambda _id: athlete, report)

    row = tables.fighters[0]
    assert (row["first_name"], row["last_name"], row["weight"], row["reach"], row["stance"]) == ("Roberto", "Soldic", "170 lbs.", '73.0"', "Southpaw")
    assert row["fighter_url"] == "https://www.espn.com.br/mma/fighter/_/id/4274796/roberto-soldic"
    assert tables.career[0]["dob"] == "Nov 02, 1994" and tables.career[0]["sig_str_acc"] == "--"
    assert len(tables.fighters) == 1  # not appended twice (Catalog shares the list)
    assert catalog.find(espn.EspnFighter("4274796", "Roberto Soldic", (22, 4, 0))) [1] == "created"


def test_refresh_records_only_advances_along_espn_timeline():
    tables = empty_tables(
        fighters=[fighter_row("Alpha", "One", 10, 2, "u1"), fighter_row("Beta", "Two", 20, 5, "u2")],
        career=[{"fighter_url": "u1", "wins": "10", "losses": "2", "draws": "0"}, {"fighter_url": "u2", "wins": "20", "losses": "5", "draws": "0"}],
    )
    comps = [competition(10, "Lightweight", (1, "Alpha One", ), (2, "Beta Two"), winner=0)]
    comps[0]["competitors"][0]["records"] = [{"summary": "11-2-0"}]  # Alpha won: 10-2 -> 11-2
    comps[0]["competitors"][1]["records"] = [{"summary": "19-6-0"}]  # Beta lost; ESPN baseline (19-5) disagrees with ours (20-5)
    event = espn.parse_scoreboard(payload(comps=comps))[0]
    report = espn.Report()
    espn.refresh_records([event], tables, espn.Catalog(tables.fighters, tables.career), report)

    assert (tables.fighters[0]["wins"], tables.career[0]["wins"]) == ("11", "11")
    assert (tables.fighters[1]["wins"], tables.career[1]["wins"]) == ("20", "20")
    assert report.records_updated == 1 and len(report.record_skipped) == 1


def test_refresh_problem_rejects_an_empty_scoreboard_a_shrinking_roster_and_a_half_bout():
    roster = [fighter_row("Alpha", "One", 1, 0)]
    upcoming = [{"event_name": "UFC 1", "fighter_1": "Alpha One", "fighter_2": "Beta Two"} for _ in range(5)]
    before = empty_tables(fighters=roster, upcoming=upcoming)
    finished = espn.EspnBout("1", "Lightweight", [], None, True)
    past = espn.EspnEvent("1", "UFC 1", date(2026, 10, 1), None, [finished])

    assert "no events" in espn.refresh_problem(before, before, [])
    assert "shrank" in espn.refresh_problem(before, empty_tables(fighters=[], upcoming=upcoming), [past])
    collapsed = empty_tables(fighters=roster, upcoming=[])
    assert "upcoming cards dropped" in espn.refresh_problem(before, collapsed, [past])
    half = empty_tables(fighters=roster, upcoming=[{"event_name": "UFC 1", "fighter_1": "Alpha One", "fighter_2": ""}])
    assert "missing a fighter" in espn.refresh_problem(before, half, [past])


def test_weight_overrides_fix_a_bout_espn_books_in_the_wrong_division():
    rows = [
        {"fighter_1": "Lucia Szabova", "fighter_2": "Tainara Lisboa", "weight_class": "Women's Flyweight"},
        {"fighter_1": "Other One", "fighter_2": "Other Two", "weight_class": "Lightweight"},
    ]
    override = [{"fighter_1": "Tainara Lisboa", "fighter_2": "Lucia Szabova", "weight_class": "Women's Bantamweight"}]
    espn.apply_weight_overrides(rows, override)
    assert [r["weight_class"] for r in rows] == ["Women's Bantamweight", "Lightweight"]


def test_an_espn_athlete_pinned_by_id_is_not_taken_for_a_namesake():
    # ESPN calls the flyweight Bruno Gustavo da Silva "Bruno Silva", the catalog name of a middleweight.
    middleweight = {**fighter_row("Bruno", "Silva", 23, 13), "fighter_url": "http://ufcstats.com/fighter-details/mw"}
    flyweight = {**fighter_row("Bruno Gustavo", "da Silva", 15, 9), "fighter_url": "http://ufcstats.com/fighter-details/fly"}
    catalog = espn.Catalog([middleweight, flyweight], pinned={"3895544": "http://ufcstats.com/fighter-details/fly"})

    assert catalog.canonical(espn.EspnFighter("3895544", "Bruno Silva", (15, 9, 2))) == "Bruno Gustavo da Silva"
    assert catalog.canonical(espn.EspnFighter("4333158", "Bruno Silva", (23, 13, 0))) == "Bruno Silva"
    # A pin to a fighter the catalog does not have is ignored.
    assert espn.Catalog([middleweight], pinned={"1": "http://ufcstats.com/fighter-details/gone"}).pinned == {}


def test_the_part_of_the_card_comes_from_the_start_time_of_each_block():
    starts = ["2026-11-14T22:00Z", "2026-11-14T22:00Z", "2026-11-15T00:00Z", "2026-11-15T00:00Z", "2026-11-15T02:00Z", "2026-11-15T02:00Z", ""]
    assert espn.card_segments(starts) == ["early_prelims", "early_prelims", "prelims", "prelims", "main", "main", ""]
    assert espn.card_segments(["2026-11-14T22:00Z", "2026-11-15T02:00Z"]) == ["prelims", "main"]


def test_a_card_with_one_start_time_or_a_main_card_too_long_to_be_one_says_nothing():
    assert espn.card_segments(["2015-07-11T19:00Z"] * 11) == [""] * 11
    one_apart = ["2012-04-14T23:00Z"] + ["2012-04-15T01:00Z"] * 11  # one bout streamed apart, the rest on one time
    assert espn.card_segments(one_apart) == [""] * 12


def test_segments_are_saved_under_the_names_the_card_rows_use():
    meta = {"event_name": "UFC 999: Alpha vs. Beta", "event_date": "November 07, 2026", "location": "", "event_url": ""}
    rows = [
        {**meta, "fight_url": "", "fighter_1": "Alpha One", "fighter_2": "Beta Two", "weight_class": "Lightweight"},
        {**meta, "fight_url": "", "fighter_1": "Gamma Three", "fighter_2": "Delta Four", "weight_class": "Welterweight"},
    ]
    tables = empty_tables(upcoming=rows)
    prelim = competition(10, "Welterweight", (3, "Gamma Thre"), (4, "Delta Four"), completed=False)  # ESPN spells one name apart
    main = competition(11, "Lightweight", (1, "Alpha One"), (2, "Beta Two"), completed=False)
    prelim["startDate"], main["startDate"] = "2026-11-08T00:00Z", "2026-11-08T02:00Z"
    event = espn.parse_scoreboard(payload(comps=[prelim, main]))[0]

    assert espn.record_segments([event], tables, espn.Catalog([])) == 2
    assert [(r["event_date"], r["fighter_1"], r["card_segment"]) for r in tables.segments] == [
        ("November 07, 2026", "Gamma Three", "prelims"),
        ("November 07, 2026", "Alpha One", "main"),
    ]
    assert espn.record_segments([event], tables, espn.Catalog([])) == 0  # nothing new the second time


def test_delayed_referee_preserves_result_and_existing_official(monkeypatch):
    event = completed_event()
    tables = empty_tables()
    espn.sync_completed_event(event, tables, espn.Catalog([], []), no_result, espn.Report())
    original = dict(tables.details[0])
    client = espn.EspnClient()
    monkeypatch.setattr(espn.time, "sleep", lambda _: None)
    monkeypatch.setattr(client, "get_json", lambda url: {"items": [
        {"firstName": "Jerin", "lastName": "Valel", "position": {"name": "Referee"}}
    ]})
    today = event.day + espn.timedelta(days=2)
    assert client.backfill_referees([event], tables, today) == 1
    assert tables.details == [{**original, "referee": "Jerin Valel"}]
    assert client.backfill_referees([event], tables, today) == 0
