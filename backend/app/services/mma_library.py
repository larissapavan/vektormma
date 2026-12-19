"""Read the shared MMA catalogue through the existing organization data services."""

import json
import re
from datetime import date, datetime
from pathlib import Path
from urllib.parse import urlencode, urlsplit
from zoneinfo import ZoneInfo

from backend.app.services.catalog_service import canonical_name, get_fighter_catalog
from backend.app.services.event_page_service import slugify, with_slugs
from backend.app.services.events_service import get_events, get_upcoming_events
from backend.app.services.results_service import _outcome
from src.ufc_predictor.config import RAW_DATA_DIR
from src.ufc_predictor.countries import country_code
from src.ufc_predictor.event_time import parse_scheduled_start
from backend.app.services.org_service import get_org_events, get_org_fighters, get_org_upcoming_events, list_orgs

_COUNTRIES = {
    "usa": "US", "united states": "US", "united states of america": "US", "brazil": "BR", "brasil": "BR",
    "united kingdom": "GB", "england": "GB", "scotland": "GB", "wales": "GB", "uk": "GB",
    "japan": "JP", "canada": "CA", "mexico": "MX", "france": "FR", "germany": "DE", "poland": "PL",
    "australia": "AU", "china": "CN", "macau": "MO", "south korea": "KR", "singapore": "SG",
    "uae": "AE", "united arab emirates": "AE", "saudi arabia": "SA", "qatar": "QA", "thailand": "TH",
    "ireland": "IE", "netherlands": "NL", "spain": "ES", "italy": "IT", "portugal": "PT",
    "czech republic": "CZ", "czechia": "CZ", "slovakia": "SK", "croatia": "HR", "sweden": "SE",
    "argentina": "AR", "chile": "CL", "russia": "RU", "new zealand": "NZ", "denmark": "DK",
}


# The PFL announced this MVP boxing event in its transition notice. It belongs
# in the agenda, independently of the organization's MMA fight catalogue.
_MVP_DUBAI_SOURCE = (
    "https://pflmma.com/news/"
    "most-valuable-promotions-christmas-eve-spectacle-jake-paul-vs-cdric-doumb-kickoff-press-conference-in-paris-quotes-photos"
)


_SEARCH_NICKNAMES = {"do bronx": "Charles Oliveira", "volka": "Alexander Volkanovski"}


def _lineup(fights):
    return sorted({
        tuple(sorted(names))
        for fight in fights
        if len(names := [search_key(name) for name in (fight.get("fighter_1"), fight.get("fighter_2"))
                         if name and name.upper() not in {"TBA", "TBD"}]) == 2
    })


def search_key(value):
    return slugify(value).replace("-", " ")


def _source_url(value):
    if not isinstance(value, str):
        return None
    try:
        url = urlsplit(value)
        return value if url.scheme in {"https", "http"} and url.hostname and not url.username else None
    except ValueError:
        return None


def _event_metadata():
    path = Path(RAW_DATA_DIR) / "agenda_metadata.json"
    if not path.is_file():
        return {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    return data if isinstance(data, dict) else {}


def _schedule_details(entry, markets):
    parsed = parse_scheduled_start(entry.get("starts_at"))
    broadcasts = entry.get("broadcasts")
    official = broadcasts.get(markets) if isinstance(broadcasts, dict) and markets else None
    return {
        "starts_at": parsed.isoformat() if parsed else None,
        "broadcast_url": _source_url(official),
    }


def _nationality_index(org):
    if org == "ufc":
        fields = ["name", "country", "country_code", "roster_country_codes"]
        fighters = get_fighter_catalog().reindex(columns=fields).fillna("").to_dict("records")
    else:
        fighters = get_org_fighters(org)
    result = {}
    for fighter in fighters:
        recorded = fighter.get("roster_country_codes") or fighter.get("country_code") or country_code(fighter.get("country")) or ""
        codes = {code.strip().split("-", 1)[0].upper() for code in recorded.split("|")}
        codes = {code for code in codes if re.fullmatch(r"[A-Z]{2}", code)}
        if codes:
            result[search_key(fighter["name"])] = codes
    return result


def agenda_nationalities():
    return sorted({code for org in ["ufc", *(org.id for org in list_orgs())]
                   for codes in _nationality_index(org).values() for code in codes})


def event_rows(upcoming, market=None, *, include_lineup=False, nationality=None, organization=None):
    metadata = _event_metadata() if upcoming else {}
    providers = [("ufc", with_slugs(get_upcoming_events() if upcoming else get_events()))]
    providers.extend((org.id, get_org_upcoming_events(org.id) if upcoming else get_org_events(org.id)) for org in list_orgs())
    rows = []
    for org, events in providers:
        if organization and org != organization:
            continue
        nationalities = _nationality_index(org) if nationality else {}
        for event in events:
            if not event.get("slug"):
                continue
            location = event.get("location") or ""
            row = {
                "id": event["slug"], "org": org, "name": event["name"], "date": event.get("date"),
                "disciplines": sorted({f.get("discipline") or "MMA" for f in event["fights"]}),
                "has_title": any(f.get("title_fight") or f.get("interim_title") for f in event["fights"]),
                "starts_at": event.get("starts_at"),
                "location": location, "venue_time_zone": event.get("venue_time_zone"),
                "country": _COUNTRIES.get(search_key(location.split(",")[-1])),
                "source_url": _source_url(event.get("event_url")), "upcoming": upcoming,
                "fight_count": event.get("fight_count", len(event["fights"])),
                "path": f'/events/{event["slug"]}' if org == "ufc" else f'/{org}/events?' + urlencode({"q": event["name"]}),
            }
            if nationality:
                matches = []
                for fight in event["fights"]:
                    first, second = fight.get("fighter_1"), fight.get("fighter_2")
                    if not first or not second:
                        continue
                    matching = [name for name in (first, second) if nationality in nationalities.get(search_key(name), ())]
                    outcome = _outcome(fight)
                    if matching and (upcoming or outcome != "pending"):
                        matches.append({"fighter_1": first, "fighter_2": second, "matching": matching,
                                        "winner": fight.get("winner"), "outcome": outcome, "discipline": fight.get("discipline")})
                if not matches:
                    continue
                row["matching_bouts"] = matches
            if upcoming:
                if include_lineup:
                    row["lineup"] = _lineup(event["fights"])
                details = {"starts_at": event.get("starts_at")}
                verified = metadata.get(f'{org}:{event["slug"]}')
                if isinstance(verified, dict):
                    details.update(verified)
                row.update(_schedule_details(details, market))
                row["fighters"] = sorted({
                    name for fight in event["fights"] for name in (fight.get("fighter_1"), fight.get("fighter_2"))
                    if name and name.upper() not in {"TBA", "TBD"}
                })
            rows.append(row)
    if upcoming and organization in {None, "pfl"} and not nationality:
        rows.append({
            "id": "mvp-paul-vs-doumbe-2026",
            "org": "pfl", "promotion_label": "MVP", "name": "Jake Paul vs. Cédric Doumbé",
            "date": "2026-12-24", "location": "Coca-Cola Arena, Dubai, United Arab Emirates",
            "country": "AE", "venue_time_zone": "Asia/Dubai",
            "source_url": _MVP_DUBAI_SOURCE, "path": _MVP_DUBAI_SOURCE,
            "upcoming": True, "fight_count": 1, "fighters": ["Jake Paul", "Cédric Doumbé"],
        })
    dated = sorted((row for row in rows if row["date"]), key=lambda row: row["date"], reverse=not upcoming)
    return dated + [row for row in rows if not row["date"]]


def fighter_rows(org):
    if org == "ufc":
        frame = get_fighter_catalog()
        return frame.loc[frame["ufc_status"] != "never", ["name", "nickname"]].fillna("").to_dict("records")
    return get_org_fighters(org)


def item(kind, org, entry):
    name = entry["name"]
    return {
        "kind": kind, "org": org, "id": entry["id"] if kind == "event" else name, "name": name,
        "path": entry["path"] if kind == "event" else f'{"" if org == "ufc" else "/" + org}/fighters?' + urlencode({"fighter": name}),
        "date": entry.get("date") if kind == "event" else None,
    }


def search_library(query, org=None):
    query = re.sub(r"\bufc(?=\d)", "ufc ", search_key(query))
    if len(query) < 2:
        return []
    tokens = query.split()
    canonical = search_key(_SEARCH_NICKNAMES.get(query) or canonical_name(query) or query)
    results = []
    for provider in (["ufc", *[org.id for org in list_orgs()]] if org is None else [org]):
        for row in fighter_rows(provider):
            name = search_key(row["name"])
            nickname = search_key(str(row.get("nickname") or ""))
            if canonical == name or all(token in f"{name} {nickname}" for token in tokens):
                rank = 0 if canonical == name or query == nickname else 1 if name.startswith(query) else 2
                results.append((rank, item("fighter", provider, row)))
    events = {(row["org"], row["id"]): row for row in [*event_rows(False), *event_rows(True)]}
    for row in events.values():
        if org and row["org"] != org:
            continue
        name = search_key(row["name"])
        if all(token in name.split() if token.isdecimal() else token in name for token in tokens):
            rank = 0 if query == name or name.startswith(f"{query} ") and tokens[-1].isdecimal() else 1 if name.startswith(query) else 2
            results.append((rank, item("event", row["org"], row)))
    results.sort(key=lambda entry: (entry[0], entry[1]["org"] != "ufc", entry[1]["name"].casefold()))
    return [row for _, row in results]


def filter_events(upcoming, org=None, country=None, query="", start=None, end=None, market=None, *, nationality=None, time_zone=None):
    tokens = search_key(query).split()
    venue_mode = time_zone == "venue"
    zone_name = time_zone or ("America/Sao_Paulo" if market == "BR" else None)
    zone = ZoneInfo(zone_name) if zone_name and not venue_mode else None
    now = datetime.now(ZoneInfo("UTC"))
    today = now.astimezone(zone).date().isoformat() if zone else date.today().isoformat()
    events = []
    for row in event_rows(upcoming, market, nationality=nationality, organization=org):
        day = row["date"]
        row_zone = ZoneInfo(row.get("venue_time_zone") or "UTC") if venue_mode else zone
        row_today = now.astimezone(row_zone).date().isoformat() if venue_mode and row_zone else today
        if row_zone and (timestamp := parse_scheduled_start(row.get("starts_at"))):
            day = timestamp.astimezone(row_zone).date().isoformat()
        if (
            (not upcoming or not day or day >= row_today)
            and (not org or row["org"] == org)
            and (not country or row["country"] == country)
            and (not start or day and day >= start)
            and (not end or day and day <= end)
            and all(token in search_key(f'{row["name"]} {row["location"]} {" ".join(row.get("fighters", []))}') for token in tokens)
        ):
            events.append((day, row))
    if (zone or time_zone) and upcoming:
        events.sort(key=lambda event: event[0] or "9999")
    return [row for _, row in events]


def csv_cell(value):
    text = str(value if value is not None else "")
    return "'" + text if re.match(r"^[\s\x00]*[=+@-]|^[\r\n\t]", text) else text


def _numbered_ufc_card(slug):
    match = re.match(r"^(ufc-\d+)(?:-|$)", slug)
    return match.group(1) if match else None


def same_event_slug(first, second):
    number = _numbered_ufc_card(first)
    return first == second or (number is not None and number == _numbered_ufc_card(second))


def favorite_schedule(kind, org, item_id, upcoming):
    return {
        row["id"]: {
            "name": row["name"], "path": row["path"], "date": row["date"], "starts_at": row.get("starts_at"),
            "fighters": sorted(search_key(name) for name in row.get("fighters", [])),
            "lineup": [list(pair) for pair in row.get("lineup", [])
                       if kind == "event" or search_key(item_id) in pair],
        }
        for row in upcoming if row["org"] == org and (
            same_event_slug(item_id, row["id"]) if kind == "event" else
            any(search_key(name) == search_key(item_id) for name in row.get("fighters", []))
        )
    }


def _lineup_changes(previous, current):
    if "lineup" not in previous or "lineup" not in current:
        return ["card_changed"] if current["fighters"] != previous["fighters"] else []
    old, new = (set(map(tuple, entry["lineup"])) for entry in (previous, current))
    removed, added = old - new, new - old
    # An opponent change requires one unambiguous shared fighter. In a reshuffled
    # card, report the individual additions and removals instead.
    if len(removed) == len(added) == 1 and set(next(iter(removed))) & set(next(iter(added))):
        return ["opponent_changed"]
    return [kind for kind, pairs in (("fight_removed", removed), ("fight_added", added)) if pairs]


def favorite_changes(before, after, completed, still_scheduled=()):
    alerts = []
    matched = set()
    for key, previous in before.items():
        current_key = key if key in after else next((slug for slug in after if same_event_slug(key, slug)), key)
        matched.add(current_key)
        current = after.get(current_key)
        if current is None:
            result = completed.get(key) or next((event for slug, event in completed.items() if same_event_slug(key, slug)), None)
            if result:
                # A completed event title may contain a winner. Use the saved card title.
                alerts.append({"kind": "result", "event": {
                    "name": previous["name"], "path": result["path"], "date": result["date"],
                }})
            elif any(same_event_slug(key, slug) for slug in still_scheduled):
                alerts.append({"kind": "fight_removed", "event": previous})
            elif not previous["date"] or previous["date"] >= date.today().isoformat():
                alerts.append({"kind": "removed", "event": previous})
            continue
        if current["date"] != previous["date"] or current["starts_at"] != previous["starts_at"]:
            alerts.append({"kind": "rescheduled", "event": current})
        alerts.extend({"kind": kind, "event": current} for kind in _lineup_changes(previous, current))
    alerts.extend({"kind": "announced", "event": event} for key, event in after.items() if key not in matched)
    return alerts


def research_fights(org, name):
    from backend.app.services.fight_history_service import get_fights_for_fighter
    from backend.app.services.org_service import get_org_fighter_fights

    fights = get_fights_for_fighter(name) if org == "ufc" else get_org_fighter_fights(org, name)
    return [
        row for row in fights if row.get("date") and (
            row.get("result") in {"win", "loss"} or row.get("outcome") in {"draw", "no_contest"}
        ) and (
            org == "ufc" or (row.get("discipline") or "").upper() == "MMA" or (org != "one" and not row.get("discipline"))
        )
    ]


def summarize_research(fights, division, start, end, method):
    rows = []
    for row in fights:
        if not start <= row["date"] <= end or (division and row.get("weight_class") != division):
            continue
        outcome = row.get("outcome")
        result = outcome if outcome in {"draw", "no_contest"} else row.get("result")
        raw_method = (row.get("method") or "").upper()
        finish = (
            "ko" if "KO" in raw_method else "submission" if "SUB" in raw_method else
            "decision" if "DEC" in raw_method else "other"
        )
        if method and (result != "win" or method != finish):
            continue
        rows.append({
            "date": row["date"], "opponent": row["opponent"], "event_name": row["event_name"],
            "division": row.get("weight_class"), "result": result, "method": row.get("method"),
        })
    return {
        "wins": sum(row["result"] == "win" for row in rows), "losses": sum(row["result"] == "loss" for row in rows),
        "draws": sum(row["result"] == "draw" for row in rows), "no_contests": sum(row["result"] == "no_contest" for row in rows),
        "fights": sorted(rows, key=lambda row: row["date"], reverse=True),
    }
