"""Refresh verified professional MMA totals for the unified directory.

The queue is rebuilt from the cards each day. Only attempted lookups need
persistent state. Keep provider data separate from training and org results.
"""

import csv
import json
import re
import time
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote_plus

import requests
from bs4 import BeautifulSoup

from scripts import scrape_sherdog_careers as sd

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw"
CACHE = RAW / "directory_records.json"
LINK = re.compile(r"https://www\.sherdog\.com/fighter/[A-Za-z0-9_-]+-(\d+)")
FIELDS = ("wins", "losses", "draws", "nc")


def rows(path):
    with path.open(encoding="utf-8-sig") as stream:
        yield from csv.DictReader(stream)


def identity(profile):
    return sorted(
        [list(pair) for pair in profile["names"].items()] + profile.get("aliases", [])
    )


def populate(directory, cache, careers=None):
    """Reuse previously verified UFC career pages and the latest directory lookup."""
    careers = careers or {}
    owners = defaultdict(set)
    accepted = {}
    for slug, person in directory.items():
        entry = cache.get(slug, {})
        record = entry.get("record")
        if entry.get("members") != identity(person):
            record = None
        name = person["names"].get("ufc")
        saved = careers.get(name)
        if (
            saved
            and saved.get("fighter") == name
            and saved["ufc_record"]["total"]
            and saved["checked"] > (record or {}).get("checked", "")
        ):
            if not record or record["url"] == saved["sherdog_url"]:
                totals = saved["complete_record"]
                record = dict(
                    source="sherdog",
                    url=saved["sherdog_url"],
                    checked=saved["checked"],
                    **{k: totals[k] for k in FIELDS},
                )
        if record and (match := LINK.fullmatch(record["url"])):
            owners[match[1]].add(slug)
            accepted[slug] = (match[1], record)
    for slug, (identifier, record) in accepted.items():
        if len(owners[identifier]) == 1:
            directory[slug].setdefault("records", []).append(record)


def attach(directory, raw):
    populate(
        directory,
        sd.load_json(raw / "directory_records.json"),
        sd.load_json(raw / "sherdog_careers.json"),
    )


def division(text):
    return sd.fold(text).replace("women s ", "").replace("womens ", "").replace(" ", "")


def index_cards(directory, today):
    index = {
        (org, name): slug for slug, p in directory.items() for org, name in identity(p)
    }
    fights = defaultdict(dict)
    upcoming = {}
    links = defaultdict(set)
    ambiguous = set()
    files = [
        RAW / "event_cards.csv",
        RAW / "upcoming_events.csv",
        RAW / "manual_fights.csv",
        *sorted(RAW.glob("*/fights.csv")),
    ]
    for path in files:
        org = "ufc" if path.parent == RAW else path.parent.name
        cancelled_path = path.parent / "cancelled_fights.csv"
        cancelled = (
            {
                (
                    r["event_date"],
                    frozenset((sd.fold(r["fighter_1"]), sd.fold(r["fighter_2"]))),
                )
                for r in rows(cancelled_path)
            }
            if cancelled_path.exists()
            else set()
        )
        if path.name not in ("upcoming_events.csv", "manual_fights.csv"):
            counts = Counter()
            for r in rows(path.parent / "fighters.csv"):
                name = r.get("name") or (r["first_name"] + " " + r["last_name"]).strip()
                counts[name] += 1
                slug = index.get((org, name))
                url = r.get("profile_url", "")
                if slug and LINK.fullmatch(url):
                    links[slug].add(url)
            ambiguous.update(
                index[org, name]
                for name, n in counts.items()
                if n > 1 and (org, name) in index
            )
        for row in rows(path):
            if (
                row.get("discipline", "").upper() not in ("", "MMA")
                or not row["event_date"]
            ):
                continue
            day = row["event_date"]
            if org == "ufc" and "," in day:
                day = datetime.strptime(day, "%B %d, %Y").date().isoformat()
            if not re.fullmatch(r"\d{4}-\d\d-\d\d", day):
                continue
            if (
                day,
                frozenset((sd.fold(row["fighter_1"]), sd.fold(row["fighter_2"]))),
            ) in cancelled:
                continue
            for side, other in (("fighter_1", "fighter_2"), ("fighter_2", "fighter_1")):
                name = row[side]
                slug = index.get((org, name))
                if not slug:
                    continue
                if day >= today and not row.get("method") and not row.get("winner"):
                    upcoming[slug] = min(day, upcoming.get(slug, day))
                elif day <= today and (row.get("method") or row.get("winner")):
                    result = (
                        ("win" if row["winner"] == name else "loss")
                        if row["winner"]
                        else None
                    )
                    fights[slug][day, sd.fold(row[other])] = (
                        division(row["weight_class"]),
                        result,
                    )
    return fights, upcoming, links, ambiguous


def verified(html, url, names, history, direct, prior, today):
    page = sd.parse_fighter_page(html)
    match = LINK.fullmatch(page["url"])
    if (
        not match
        or match[1] != LINK.fullmatch(url)[1]
        or not any(sd.same_name(n, page["name"]) for n in names)
    ):
        return None
    soup = BeautifulSoup(html, "html.parser")
    weight = soup.select_one('a[href*="fightfinder?weightclass="]')
    bouts = page["fights"]
    if (
        not weight
        or not bouts
        or any(not b["date"] or b["date"] > today for b in bouts)
    ):
        return None
    if division(weight.get_text(strip=True)) not in {v[0] for v in history.values()}:
        return None
    # A malformed draw or NC must not silently disappear from the totals.
    pro_rows = sum(
        len(table.select("tr:not(.table_head):has(td)"))
        for table in soup.select(".module.fight_history")
        if table.find_previous_sibling()
        and table.find_previous_sibling().get_text(" ", strip=True).upper()
        == "FIGHT HISTORY - PRO"
    )
    if pro_rows != len(bouts):
        return None
    totals = sd._record(bouts)
    for css, field in (("win", "wins"), ("lose", "losses")):
        count = soup.select_one(f".winloses.{css} span:last-child")
        if not count or count.get_text(strip=True) != str(totals[field]):
            return None
    if prior and (
        sum(prior[k] for k in FIELDS) > len(bouts)
        or LINK.fullmatch(prior["url"])[1] != match[1]
    ):
        return None
    if not direct and len(history) < 2:
        return None
    used = set()
    for (day, opponent), (_, result) in history.items():
        found = [
            i
            for i, b in enumerate(bouts)
            if i not in used
            and sd.fold(b["opponent"]) == opponent
            and sd._within_a_day(day, b["date"])
            and (not result or result == b["result"])
        ]
        if len(found) != 1:
            return None
        used.add(found[0])
    if not used:
        return None
    return dict(
        source="sherdog",
        url=page["url"],
        checked=today,
        **{k: totals[k] for k in FIELDS},
    )


def queue(directory, cache, fights, upcoming, links, ambiguous, today):
    pending = []
    for slug, history in fights.items():
        if (
            slug in ambiguous
            or len(links[slug]) > 1
            or (not links[slug] and len(history) < 2)
        ):
            continue
        state = cache.get(slug, {})
        if state.get("members") != identity(directory[slug]):
            state = {}
        last = state.get("attempt", "")
        latest = max(history)[0]
        scheduled = slug in upcoming
        days = 7 if scheduled or state.get("reason") else 90
        if (
            last
            and last >= latest
            and date.fromisoformat(last) + timedelta(days=days) > today
        ):
            continue
        missing = not any(
            r["source"] != "sherdog" for r in directory[slug].get("records", [])
        )
        pending.append(
            (
                not scheduled,
                upcoming.get(slug, ""),
                not missing,
                not bool(links[slug]),
                last,
                -date.fromisoformat(latest).toordinal(),
                slug,
            )
        )
    ordered = [p[-1] for p in sorted(pending)]
    # Reserve every fourth slot for a known ID with a missing career.
    # Otherwise the next card can starve the older profiles indefinitely.
    backlog = [
        k
        for k in ordered
        if k not in upcoming and links[k] and not directory[k].get("records")
    ]
    reserved = set(backlog)
    regular = [k for k in ordered if k not in reserved]
    output = []
    for i in range(max(len(backlog), (len(regular) + 2) // 3)):
        output.extend(regular[3 * i : 3 * i + 3])
        output.extend(backlog[i : i + 1])
    return output


def refresh(limit=30):
    directory = json.loads((ROOT / "frontend/public/profiles.json").read_text())
    today = datetime.now(timezone.utc).date()
    day = today.isoformat()
    cache = sd.load_json(CACHE)
    fights, upcoming, links, ambiguous = index_cards(directory, day)
    careers = sd.load_json(RAW / "sherdog_careers.json")
    for slug, person in directory.items():
        saved = careers.get(person["names"].get("ufc"))
        if saved and LINK.fullmatch(saved["sherdog_url"]):
            links[slug].add(saved["sherdog_url"])
    pending = queue(directory, cache, fights, upcoming, links, ambiguous, today)
    print(
        f"{len(pending)} eligible, {sum(k in upcoming for k in pending)} scheduled, {len(ambiguous)} namesakes excluded",
        flush=True,
    )
    session = requests.Session()
    session.headers["User-Agent"] = sd.USER_AGENT
    deadline = time.monotonic() + 240

    def read(url):
        if time.monotonic() >= deadline:
            raise requests.Timeout("refresh budget reached")
        time.sleep(1.2)
        response = session.get(url, timeout=12)
        if response.status_code == 404:
            return ""
        response.raise_for_status()
        return response.text

    for slug in pending[:limit]:
        if time.monotonic() > deadline:
            break
        p = directory[slug]
        old = cache.get(slug, {})
        if old.get("members") != identity(p):
            old = {}
        prior = old.get("record")
        names = list(p["names"].values())
        urls = sorted(links[slug])
        if prior and not urls:
            urls = [prior["url"]]
        try:
            if not urls and len(fights[slug]) >= 2:
                query = quote_plus(sd.fold(names[0]))
                html = read(f"{sd.BASE_URL}/stats/fightfinder?SearchTxt={query}")
                urls = sd.ranked_candidates(names[0], sd.search_candidates(html))
            matches = []
            for url in dict.fromkeys(urls):
                if LINK.fullmatch(url):
                    record = verified(
                        read(url),
                        url,
                        names,
                        fights[slug],
                        bool(links[slug]),
                        prior,
                        day,
                    )
                    if record:
                        matches.append(record)
        except requests.RequestException as exc:
            print(f"::warning::Sherdog lookup interrupted at {slug}: {exc}", flush=True)
            if exc.response is not None and exc.response.status_code in (403, 429):
                break
            if time.monotonic() >= deadline:
                break
            cache[slug] = dict(
                old, members=identity(p), attempt=day, reason="temporary error"
            )
            continue
        state = dict(old, members=identity(p), attempt=day)
        if len(matches) == 1:
            state["record"] = matches[0]
            state.pop("reason", None)
        else:
            state["reason"] = "unverified" if urls else "no candidate"
        cache[slug] = state
        print(slug, state.get("reason", "verified"), flush=True)
    tmp = CACHE.with_suffix(".tmp")
    tmp.write_text(
        json.dumps(cache, ensure_ascii=False, sort_keys=True, indent=2) + "\n"
    )
    tmp.replace(CACHE)


if __name__ == "__main__":
    refresh()
