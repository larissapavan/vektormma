"""Compare the production organization pages and API with the CSVs in this checkout."""

from __future__ import annotations

import argparse
import csv
import json
from collections import Counter, defaultdict
from datetime import datetime, timezone
from html import unescape
from pathlib import Path
from urllib.parse import quote

from scripts.check_site import DEFAULT_BASE, fetch

RAW = Path(__file__).resolve().parents[1] / "data" / "raw"
INCIDENT_CARDS = {
    "pfl": {"pflmena-12", "pfl-africa-kigali-2026"},
    "one": {"one-friday-fights-182"},
    "jungle-fight": {"jungle-fight-115573"},
}
HISTORICAL_PFL_CARDS = ("pfl-returns-to-dubai", "pfl-morocco")
RESULT_FIELDS = ("fighter_1", "fighter_2", "winner", "method", "round", "discipline")


def result_key(fight: dict) -> tuple:
    fighters = sorted(str(fight.get(field) or "") for field in RESULT_FIELDS[:2])
    return (*fighters, *(str(fight.get(field) or "") for field in RESULT_FIELDS[2:]))


def expected_cards(org: str) -> dict[str, list[dict]]:
    with (RAW / org / "fights.csv").open(encoding="utf-8-sig", newline="") as handle:
        cards = defaultdict(list)
        for row in csv.DictReader(handle):
            if row["winner"] or row["method"]:
                cards[row["event_slug"]].append(row)
    recent = sorted(cards, key=lambda slug: cards[slug][0]["event_date"], reverse=True)[:3]
    historical = HISTORICAL_PFL_CARDS if org == "pfl" else ()
    return {slug: cards[slug] for slug in dict.fromkeys([*recent, *sorted(INCIDENT_CARDS[org]), *historical])}


def check_results(base: str, api_prefix: str = "/api", *, pages: bool = True, get=fetch) -> tuple[list[str], list[str]]:
    problems: list[str] = []
    evidence: list[str] = []
    today = datetime.now(timezone.utc).date().isoformat()
    base = base.rstrip("/")
    api = base + api_prefix

    def load(path: str) -> list | None:
        status, body = get(api + path)
        if status == 200:
            try:
                data = json.loads(body)
                if isinstance(data, list) and all(isinstance(row, dict) for row in data):
                    return data
            except ValueError:
                pass
        problems.append(f"{path}: expected a JSON list, HTTP {status or 'unreachable'}.")
        return None

    for org in INCIDENT_CARDS:
        expected = expected_cards(org)
        upcoming = load(f"/orgs/{org}/events/upcoming")
        if upcoming is not None:
            for event in upcoming:
                day = event.get("date") or ""
                slug = event.get("slug")
                if (day and day < today) or slug in expected:
                    problems.append(f"{org}: {event.get('name')} ({day}) still appears in upcoming events.")
                if org == "one" and str(event.get("name", "")).startswith("ONE 174") and day.startswith("2026-12"):
                    problems.append("ONE 174 still appears on the unconfirmed December date.")
        results = load(f"/orgs/{org}/events")
        if results is not None:
            by_slug = {event.get("slug"): event for event in results}
            for slug, fights in expected.items():
                if not fights:
                    problems.append(f"{org}/{slug}: verified results missing from the checkout.")
                    continue
                event = by_slug.get(slug, {})
                actual = Counter(result_key(fight) for fight in event.get("fights", []) if fight.get("winner") or fight.get("method"))
                wanted = Counter(map(result_key, fights))
                if actual != wanted or event.get("date") != fights[0]["event_date"]:
                    newest = results[0].get("name") if results else "none"
                    problems.append(f"{org}/{slug}: {sum(actual.values())}/{len(fights)} results, "
                                    f"{sum((wanted - actual).values())} missing or different, latest served card: {newest}.")
                    continue
                evidence.append(f"{org}: {event['name']} — {len(fights)} results matched.")
                if slug in INCIDENT_CARDS[org]:
                    first = fights[0]
                    name, opponent = first["fighter_1"], first["fighter_2"]
                    history = load(f"/orgs/{org}/fighters/{quote(name, safe='')}/fights")
                    if history is not None:
                        matches = [
                            row for row in history
                            if row.get("event_name") == event["name"] and row.get("date") == event["date"]
                            and row.get("opponent") == opponent and str(row.get("winner") or "") == first["winner"]
                            and str(row.get("discipline") or "") == (first.get("discipline") or "")
                        ]
                        if len(matches) != 1:
                            problems.append(f"{org}: {name}'s history has {len(matches)} matching bouts for {event['name']}.")
                        else:
                            evidence.append(f"{org}: {name}'s history has one matching bout against {opponent}.")
        if pages:
            for locale in ("", "/en", "/es", "/fr"):
                path = f"{locale}/{org}/events"
                status, body = get(base + path)
                if status != 200 or '<div id="root">' not in body:
                    problems.append(f"{path}: expected the public application, HTTP {status or 'unreachable'}.")
                    continue
                names = [fights[0]["event_name"] for fights in list(expected.values())[:2] if fights]
                missing = [name for name in names if name not in unescape(body)]
                if missing:
                    problems.append(f"{path}: HTML is missing {', '.join(sorted(missing))}.")
                else:
                    evidence.append(f"{path}: published card names found in the HTML.")
    return problems, evidence


def check_refresh(base: str, api_prefix: str, get=fetch) -> tuple[bool, str]:
    expected = json.loads((RAW / "refresh_status.json").read_text())["espn"]["last_success"][:10]
    status, body = get(f"{base.rstrip('/')}{api_prefix}/data-info")
    try:
        actual = json.loads(body).get("last_updated") if status == 200 else None
    except (ValueError, AttributeError):
        actual = None
    if actual != expected:
        return False, f"/data-info: expected results refresh {expected}, got {actual or 'no date'} (HTTP {status})."
    return True, f"/data-info: results refresh {actual} matched the deployment."


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", default=DEFAULT_BASE)
    parser.add_argument("--api-prefix", default="/api")
    parser.add_argument("--api-only", action="store_true")
    parser.add_argument("--check-refresh", action="store_true")
    args = parser.parse_args()
    problems, evidence = check_results(args.base, args.api_prefix, pages=not args.api_only)
    if args.check_refresh:
        matched, message = check_refresh(args.base, args.api_prefix)
        (evidence if matched else problems).append(message)
    print("\n".join([*evidence, *[f"PROBLEM: {problem}" for problem in problems]]))
    return bool(problems)


if __name__ == "__main__":
    raise SystemExit(main())
