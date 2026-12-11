"""Read the shared MMA catalogue through the existing organization data services."""

import json
import re
from datetime import date
from datetime import datetime
from pathlib import Path
from urllib.parse import urlencode, urlsplit

from backend.app.services.catalog_service import get_fighter_catalog
from backend.app.services.event_page_service import slugify, with_slugs
from backend.app.services.events_service import get_events, get_upcoming_events
from src.ufc_predictor.config import RAW_DATA_DIR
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
    start = entry.get("starts_at")
    try:
        parsed = datetime.fromisoformat(start) if isinstance(start, str) else None
    except ValueError:
        parsed = None
    broadcasts = entry.get("broadcasts")
    official = broadcasts.get(markets) if isinstance(broadcasts, dict) and markets else None
    return {
        "starts_at": parsed.isoformat() if parsed and parsed.utcoffset() is not None else None,
        "broadcast_url": _source_url(official),
    }


def event_rows(upcoming, market=None):
    metadata = _event_metadata() if upcoming else {}
    providers = [("ufc", with_slugs(get_upcoming_events() if upcoming else get_events()))]
    providers.extend((org.id, get_org_upcoming_events(org.id) if upcoming else get_org_events(org.id)) for org in list_orgs())
    rows = []
    for org, events in providers:
        for event in events:
            if not event.get("slug"):
                continue
            location = event.get("location") or ""
            row = {
                "id": event["slug"], "org": org, "name": event["name"], "date": event.get("date"),
                "location": location, "country": _COUNTRIES.get(search_key(location.split(",")[-1])),
                "source_url": _source_url(event.get("event_url")), "upcoming": upcoming,
                "fight_count": event.get("fight_count", len(event["fights"])),
                "path": f'/events/{event["slug"]}' if org == "ufc" else f'/{org}/events?' + urlencode({"q": event["name"]}),
            }
            if upcoming:
                details = metadata.get(f'{org}:{event["slug"]}', {})
                row.update(_schedule_details(details if isinstance(details, dict) else {}, market))
                row["fighters"] = sorted({
                    name for fight in event["fights"] for name in (fight.get("fighter_1"), fight.get("fighter_2"))
                    if name and name.upper() not in {"TBA", "TBD"}
                })
            rows.append(row)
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
    query = search_key(query)
    if len(query) < 2:
        return []
    tokens = query.split()
    results = []
    for provider in (["ufc", *[org.id for org in list_orgs()]] if org is None else [org]):
        for row in fighter_rows(provider):
            name = search_key(row["name"])
            nickname = search_key(str(row.get("nickname") or ""))
            if all(token in f"{name} {nickname}" for token in tokens):
                rank = 0 if query == name else 1 if name.startswith(query) else 2
                results.append((rank, item("fighter", provider, row)))
    events = {(row["org"], row["id"]): row for row in [*event_rows(False), *event_rows(True)]}
    for row in events.values():
        if org and row["org"] != org:
            continue
        name = search_key(row["name"])
        if all(token in name for token in tokens):
            results.append((0 if query == name else 1 if name.startswith(query) else 2, item("event", row["org"], row)))
    results.sort(key=lambda entry: (entry[0], entry[1]["org"] != "ufc", entry[1]["name"].casefold()))
    return [row for _, row in results]


def filter_events(upcoming, org=None, country=None, query="", start=None, end=None, market=None):
    tokens = search_key(query).split()
    return [
        row for row in event_rows(upcoming, market)
        if (not org or row["org"] == org)
        and (not country or row["country"] == country)
        and (not start or row["date"] and row["date"] >= start)
        and (not end or row["date"] and row["date"] <= end)
        and all(token in search_key(f'{row["name"]} {row["location"]} {" ".join(row.get("fighters", []))}') for token in tokens)
    ]


def csv_cell(value):
    text = str(value if value is not None else "")
    return "'" + text if re.match(r"^[\s\x00]*[=+@-]|^[\r\n\t]", text) else text

def favorite_schedule(kind, org, item_id, upcoming):
    return {
        row["id"]: {
            "name": row["name"], "path": row["path"], "date": row["date"], "starts_at": row.get("starts_at"),
            "fighters": sorted(search_key(name) for name in row.get("fighters", [])),
        }
        for row in upcoming if row["org"] == org and (
            row["id"] == item_id if kind == "event" else
            any(search_key(name) == search_key(item_id) for name in row.get("fighters", []))
        )
    }


def favorite_changes(before, after, completed):
    alerts = []
    for key, previous in before.items():
        current = after.get(key)
        if current is None:
            result = completed.get(key)
            if result:
                alerts.append({"kind": "result", "event": result})
            elif not previous["date"] or previous["date"] >= date.today().isoformat():
                alerts.append({"kind": "removed", "event": previous})
        elif current["date"] != previous["date"] or current["starts_at"] != previous["starts_at"]:
            alerts.append({"kind": "rescheduled", "event": current})
        elif current["fighters"] != previous["fighters"]:
            alerts.append({"kind": "card_changed", "event": current})
    alerts.extend({"kind": "announced", "event": event} for key, event in after.items() if key not in before)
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
