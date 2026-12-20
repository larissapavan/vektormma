"""Report announced bouts whose results are still missing after the source refresh window."""

from __future__ import annotations

import argparse
import json
from collections import Counter
from datetime import date
from pathlib import Path

from scripts.check_site import DEFAULT_BASE, fetch
from scripts.mma_updates import RAW, REVISED_BOOKINGS, SOURCES, check_bookings, day, rows


def check_delays(
    base: str = DEFAULT_BASE, *, raw: Path = RAW, today: date | None = None, get=fetch,
) -> list[str]:
    today = today or date.today()
    bookings = json.loads((raw / "mma_checks.json").read_text(encoding="utf-8"))["expected"]
    bookings = {REVISED_BOOKINGS.get(key, key): label for key, label in bookings.items()}
    cancelled = {
        ("ufc", day(fight["event_date"]), *sorted((fight["fighter_1"], fight["fighter_2"])))
        for fight in rows(raw / "cancelled_fights.csv")
    }
    local = set()
    for org in SOURCES:
        path = raw / ("event_cards.csv" if org == "ufc" else f"{org}/fights.csv")
        for fight in rows(path):
            if not fight["event_date"]:
                continue
            key = (org, day(fight["event_date"]), *sorted((fight["fighter_1"], fight["fighter_2"])))
            if (fight.get("outcome") or "").lower() in {"cancelled", "canceled"}:
                cancelled.add(key)
            elif fight.get("winner") or fight.get("method"):
                local.add(key)
    _, due = check_bookings(bookings, set(), cancelled, today.isoformat())
    if not due:
        return []

    status, body = get(f"{base.rstrip('/')}/api/results/recent?days=31")
    if status != 200:
        return [f"public API: could not check delayed results (HTTP {status or 'unreachable'})."]
    try:
        events = json.loads(body)["events"]
        live = {
            (event["org_id"], event["date"], *sorted((fight["fighter_1"], fight["fighter_2"])))
            for event in events for fight in event["fights"]
            if fight["outcome"] in {"win", "draw", "no_contest"}
        }
    except (ValueError, TypeError, KeyError):
        return ["public API: invalid recent results response."]

    _, missing_locally = check_bookings(bookings, local, cancelled, today.isoformat())
    _, missing_on_site = check_bookings(bookings, live, cancelled, today.isoformat())
    waiting_for_data = set(missing_locally)
    cards = Counter()
    for booking in missing_on_site:
        org, when, _, _ = booking.split("|", 3)
        stage = "source refresh" if booking in waiting_for_data else "public API publication"
        cards[stage, org, when, bookings[booking]] += 1
    return [f"{stage}: {event} ({org}, {when}) has {count} bout(s) awaiting an official result."
            for (stage, org, when, event), count in sorted(cards.items())]


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default=DEFAULT_BASE)
    args = parser.parse_args()
    problems = check_delays(args.base)
    for problem in problems:
        print(f"::error::{problem}")
    if not problems:
        print("No unresolved result delays in the monitored bookings.")
    return int(bool(problems))


if __name__ == "__main__":
    raise SystemExit(main())
