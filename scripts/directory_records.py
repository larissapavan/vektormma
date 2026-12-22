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
from src.ufc_predictor.bout_rules import bout_discipline

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw"
CACHE = RAW / "directory_records.json"
LINK = re.compile(r"https://www\.sherdog\.com/fighter/[A-Za-z0-9_-]+-(\d+)")
FIELDS = ("wins", "losses", "draws", "nc")


# Corrections are scoped to the provider ID and the specific bout. Never
# infer a global alias or relax the date window for unrelated opponents.
BOUT_NAMES = {
    ("84616", "2024-01-27", "christopher daniel"): "chris daniel",
    ("145945", "2022-09-10", "li jingliang"): "jingliang li",
    ("145945", "2020-05-30", "gabe green"): "gabriel green",
    ("145945", "2023-05-13", "ian machado garry"): "ian garry",
    ("388474", "2025-10-04", "vlasto cepo"): "vlastislav cepo",
    ("72107", "2024-02-17", "ian machado garry"): "ian garry",
    ("167419", "2026-08-01", "vlasto cepo"): "vlastislav cepo",
    ("101401", "2020-02-22", "yan xiaonan"): "xiaonan yan",
    ("357627", "2026-08-08", "jose montanha"): "jose luiz",
    ("241133", "2025-07-19", "ateba gautier"): "ateba abega gautier",
    ("231521", "2021-05-01", "loma lookboonmee"): "konklak suphisara",
    ("231521", "2024-08-03", "viktoriia dudakova"): "victoria dudakova",
    ("50916", "2022-06-11", "maheshate"): "maheshate hayisaer",
    ("50916", "2024-07-20", "seungwoo choi"): "seung woo choi",
    ("50916", "2023-04-08", "shayilan nuerdanbieke"): "nuerdanbieke shayilan",
    ("50916", "2020-01-17", "chepe mariscal"): "jose mariscal",
    ("106305", "2017-01-15", "bj penn"): "b j penn",
    ("106305", "2025-04-12", "patricio pitbull"): "patricio freire",
    ("385313", "2026-10-30", "matt adams"): "matthew adams",
    ("442299", "2026-12-19", "oleksii polischuck"): "oleksii polishchuk",
    ("25761", "2016-06-17", "thiago goncalves"): "thiago jambo goncalves",
    ("25761", "2020-09-11", "cristhian torres"): "cristian torres",
    ("221417", "2022-02-26", "rongzhu"): "zhu rong",
    ("33508", "2023-07-29", "abou tounkara"): "aboubakar tounkara",
    ("212289", "2024-03-16", "ovince saint preux"): "ovince st preux",
    ("212289", "2025-12-13", "marcus buchecha"): "marcus almeida",
    ("109565", "2019-07-27", "wendell marques"): "wendell de oliveira marques",
    ("109565", "2019-06-08", "alberto pereira"): "alberto emiliano pereira",
    ("180781", "2026-10-03", "khaos williams"): "kalinn williams",
    ("68057", "2024-10-05", "ovince saint preux"): "ovince st preux",
    ("68057", "2019-05-11", "rogerio nogueira"): "antonio rogerio nogueira",
    ("68057", "2026-04-25", "marcus buchecha"): "marcus almeida",
    ("129433", "2026-09-05", "fabio henrique"): "fabio henrique dourado",
    ("371652", "2021-12-30", "jhonathan azevedo"): "jhonathan souza",
    ("199349", "2023-07-15", "xie wei"): "wei xie",
    ("199349", "2021-12-03", "hu yong"): "yong hu",
    ("199349", "2020-11-06", "kim kyu sung"): "kyu sung kim",
}
# Air date vs. taping date, ONE on TNT 3 and Inside the Matrix 2.
TAPED = {
    ("199349", "2021-04-22", "reece mclaren"): "2021-04-07",
    ("199349", "2020-11-06", "kim kyu sung"): "2020-10-30",
}
# A current division may differ from the division at the verified event.
# Keys are the Sherdog IDs linked by the card, not athlete names.
EVENT_WEIGHTS = {
    "435048": ("2026-12-12", "matheus silva", "catchweight"),  # Jungle Fight 158 / 115573
    "418006": ("2026-12-18", "trever devestern", "lightweight"),  # Sherdog event 115354
    "235531": (
        "2026-12-18",
        "michael jamiyandorj",
        "bantamweight",
    ),  # Sherdog event 115354
    "471603": (
        "2026-12-19",
        "kacper sochacki",
        "lightheavyweight",
    ),  # Sherdog event 114438
    "434750": ("2026-12-18", "jacob wiggins", "bantamweight"),  # Sherdog event 115354
    "293547": ("2026-12-18", "damion nelson", "featherweight"),  # Sherdog event 115354
    "478558": (
        "2026-12-19",
        "jorge akira yoshihara",
        "flyweight",
    ),  # Sherdog event 115574
    "441475": (
        "2026-12-19",
        "jakub cichowicz",
        "featherweight",
    ),  # Sherdog event 114438
    "453045": (
        "2026-12-19",
        "grzegorz kowalski",
        "featherweight",
    ),  # Sherdog event 114438
    "375326": (
        "2026-12-19",
        "patryk kaczmarczyk",
        "featherweight",
    ),  # Sherdog event 114438
    "435194": (
        "2026-12-18",
        "charlie cleveland",
        "heavyweight",
    ),  # Sherdog event 115354
    "312503": ("2026-12-19", "ivanildo delfino", "flyweight"),  # Sherdog event 115574
    "444939": ("2026-12-18", "themba gorimbo", "middleweight"),  # Sherdog event 115354
    "117729": (
        "2026-12-18",
        "said magomed esembaev",
        "middleweight",
    ),  # Sherdog event 115354
    "457062": ("2026-12-19", "lana karine", "flyweight"),  # Sherdog event 115574
    "299965": ("2026-09-25", "milan ulman", "welterweight"),  # RFA 33 / 113474
    "494938": ("2026-11-07", "jan svagerko", "welterweight"),  # OKTAGON 97 / 113641
    "453421": ("2026-09-26", "oskar staszczak", "welterweight"),  # OKTAGON 94 / 110589
    "42574": (
        "2026-07-18",
        "ibragim chuzhigaev",
        "lightheavyweight",
    ),  # KSW 120 / 112615
    "133593": ("2026-10-31", "rene runge", "catchweight"),  # OKTAGON 96 / 114020
    "199349": (
        "2026-09-12",
        "willie van rooyen",
        "flyweight",
    ),  # ONE Samurai 3 / 113346, 135 lb
}
EVENT_LINKS = {
    (
        "oktagon",
        "Robin Chaloupka",
    ): "Robin-Chaloupka-299965",  # Cage Game 2 / 115319, exhibition
    (
        "rizin",
        "Razhabali Shaydullaev",
    ): "Rajabali-Shaidullaev-365469",  # Super Rizin 5 / 112576
    ("oktagon", "Jan Holzer"): "Jan-Holzer-494938",  # OKTAGON 97 / 113641
}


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
    for member, path in EVENT_LINKS.items():
        if member in index:
            links[index[member]].add(f"{sd.BASE_URL}/fighter/{path}")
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
            if bout_discipline(row).upper() not in ("", "MMA") or not row["event_date"]:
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
    # Cage Game 2 links the OKTAGON athlete to Sherdog but is an
    # exhibition. Validate the pro record against RFA 33 instead, without
    # inserting that external win into the promotion's own history.
    robin = index.get(("oktagon", "Robin Chaloupka"))
    if (
        robin
        and "https://www.sherdog.com/fighter/Robin-Chaloupka-299965" in links[robin]
    ):
        fights[robin]["2026-09-25", "milan ulman"] = ("welterweight", "win")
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
    evidence = EVENT_WEIGHTS.get(match[1])
    checked_class = (
        evidence and history.get(evidence[:2], (None, None))[0] == evidence[2]
    )
    if not checked_class and division(weight.get_text(strip=True)) not in {
        v[0] for v in history.values()
    }:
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
        key = (match[1], day, opponent)
        found = [
            i
            for i, b in enumerate(bouts)
            if i not in used
            and sd.fold(b["opponent"]) in (opponent, BOUT_NAMES.get(key))
            and (
                sd._within_a_day(day, b["date"])
                or (key in TAPED and sd._within_a_day(TAPED[key], b["date"]))
            )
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
