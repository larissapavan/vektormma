"""One UFC event on a page of its own (/events/ufc-334-gane-vs-hokit): the card, the official results and the model's saved picks.

The address is the event's name as a slug. Two events with the same name would share it, so every one after the first (by
date) gets its day appended; new events are always later, so the address of an existing event does not change. A card
whose headliner changes gets a new name and address. Known previous addresses are aliases.
"""

from __future__ import annotations

import re
import unicodedata

from .events_service import get_events, get_upcoming_events
from .results_service import UFC_ID, UFC_NAME, _fight, _pair, _picks_by_fight
from .track_record_service import load_log

_cache: dict = {}
EVENT_SLUG_ALIASES = {
    "ufc-fight-night-adesanya-vs-magomedov": "ufc-fight-night-adesanya-vs-kopylov",
}


def slugify(text: str) -> str:
    """'UFC 334: Gane vs. Hokit' -> 'ufc-334-gane-vs-hokit'. Same steps as athlete_slug in scripts/build_seo_athletes.py."""
    decomposed = unicodedata.normalize("NFD", text)
    stripped = "".join(char for char in decomposed if not 0x300 <= ord(char) <= 0x36F)
    return "-".join(re.sub(r"[^a-z0-9]+", " ", stripped.lower().replace(".", "")).split())


def _all_events(past: list[dict], upcoming: list[dict]) -> list[dict]:
    """Keep official results and any remaining announced bouts while a card is underway."""
    by_event = {(event["name"], event.get("date")): event for event in past}
    for event in upcoming:
        key = (event["name"], event.get("date"))
        official = by_event.get(key)
        if official is None:
            by_event[key] = event
            continue
        seen = {_pair(fight["fighter_1"], fight["fighter_2"]) for fight in official["fights"]}
        pending = [fight for fight in event["fights"] if _pair(fight["fighter_1"], fight["fighter_2"]) not in seen]
        by_event[key] = {**official, "fights": [*official["fights"], *pending]}
    return sorted(by_event.values(), key=lambda event: event.get("date") or "9999")


def _index() -> tuple[dict[str, dict], list[str]]:
    past, upcoming = get_events(), get_upcoming_events()
    if _cache.get("past") is not past or _cache.get("upcoming") != upcoming:
        by_slug: dict[str, dict] = {}
        order: list[str] = []
        for event in _all_events(past, upcoming):
            slug = slugify(event["name"]) or "event"
            if slug in by_slug:
                slug = f"{slug}-{event.get('date') or len(order)}"
            by_slug[slug] = event
            order.append(slug)
        _cache.update(past=past, upcoming=upcoming, by_slug=by_slug, order=order)
    return _cache["by_slug"], _cache["order"]


def event_slugs() -> dict[tuple[str, str | None], str]:
    """(name, date) -> slug, for the lists to link to each event's page."""
    by_slug, _ = _index()
    return {(event["name"], event.get("date")): slug for slug, event in by_slug.items()}


def with_slugs(events: list[dict]) -> list[dict]:
    slugs = event_slugs()
    return [{**event, "slug": slugs.get((event["name"], event.get("date")))} for event in events]


def _neighbour(order: list[str], by_slug: dict[str, dict], index: int) -> dict | None:
    if not 0 <= index < len(order):
        return None
    event = by_slug[order[index]]
    return {"slug": order[index], "name": event["name"], "date": event.get("date")}


def get_event_page(slug: str, picks: dict | None = None) -> dict | None:
    """`picks` (results_service._picks_by_fight of the log) can be passed in when building many pages at once."""
    by_slug, order = _index()
    slug = EVENT_SLUG_ALIASES.get(slug, slug)
    event = by_slug.get(slug)
    if event is None:
        return None
    day = event.get("date") or ""
    picks = picks if picks is not None else _picks_by_fight(load_log())
    fights = [_fight(fight, day, picks, include_snapshot=True) for fight in event["fights"]]
    decided = sum(1 for fight in fights if fight["outcome"] != "pending")
    scored = [fight["pick"] for fight in fights if fight["pick"] and fight["pick"]["correct"] is not None]
    position = order.index(slug)
    return {
        "slug": slug,
        "org_id": UFC_ID,
        "org_name": UFC_NAME,
        "name": event["name"],
        "date": event.get("date"),
        "location": event.get("location"),
        "source_url": event.get("source_url") or event.get("event_url") or next(
            (fight["fight_url"] for fight in event["fights"] if fight.get("fight_url")), None,
        ),
        "status": "upcoming" if not decided else "past" if decided == len(fights) else "in_progress",
        "fights": fights,
        "decided": decided,
        "total": len(fights),
        "picks_resolved": len(scored),
        "picks_correct": sum(1 for pick in scored if pick["correct"]),
        "previous": _neighbour(order, by_slug, position - 1),
        "next": _neighbour(order, by_slug, position + 1),
    }
