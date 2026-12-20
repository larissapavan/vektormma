"""Scrape the Professional Fighters League (PFL) events, fights, fighters and rankings from pflmma.com.

Only the public, server-rendered pages that pflmma.com/robots.txt allows are read: the events list and sitemap, one
page per event, one page per fighter and the rankings. The site's /ajax/ and /smt/ endpoints (which load the live fight
card and the stats) are disallowed in robots.txt and are never called.

What each page gives:
- event page   JSON-LD with the name, venue, every pairing, the winner and a coarse method ("by Decision"); the visible
               header has the real local date (the JSON-LD date is a day late for the older events).
- fighter page profile (record, age, height, reach, country, camp, photo) and every fight of that fighter with its
               weight class, stage (Semifinal, Championship...), method, round and time.
- rankings     the champions (vacant, interim) and the top 10 of each division and the men's pound-for-pound.
- season stats the "<year> PFL SEASON" blocks of a fighter page (strikes, takedowns, punch speed, as the site prints them),
               written as they are: the site's own counts, not comparable to the UFC's significant strikes.

Output (data/raw/pfl/):
    fights.csv    one row per bout, announced or fought, with the event on every row
    fighters.csv  one row per fighter
    rankings.csv  same layout as data/raw/rankings.csv (rank 0 = champion) plus the title status
    fighter_stats.csv  one row per fighter and PFL season with stats; a row with an empty season only says the page was read
                       and prints none (so it is not read again)

The first run reads about 1,400 fighter pages (about 15 minutes at the default delay). Later runs only re-read events
of the last REFRESH_DAYS days and upcoming ones, the fighters on them, new fighters and the ranked ones.

Usage (from the repo root):
    python -m scripts.scrape_pfl --dry-run              # parse and report, write nothing
    python -m scripts.scrape_pfl                        # incremental refresh
    python -m scripts.scrape_pfl --full                 # re-read every event and fighter page
    python -m scripts.scrape_pfl --stats-only           # only read the fighter pages never read for season stats (writes fighter_stats.csv alone)
    python -m scripts.scrape_pfl --photos --limit 300   # also download headshots as small WebP files
    python -m scripts.scrape_pfl --cache-dir .pfl-cache # keep downloaded pages, so an interrupted run can resume
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import time
from collections import Counter
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlparse

import requests
from bs4 import BeautifulSoup

if __package__ in (None, ""):
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from scripts.scrape_espn import ascii_name, load_csv, name_key, save_csv
from src.ufc_predictor.config import BASE_DIR, RAW_DATA_DIR
from src.ufc_predictor.event_time import structured_event_start
from src.ufc_predictor.countries import country_code, english_name

BASE_URL = "https://pflmma.com"
EVENTS_URL = f"{BASE_URL}/events"
SITEMAP_URL = f"{BASE_URL}/sitemap.xml"
RANKINGS_URL = f"{BASE_URL}/rankings"

OUTPUT_DIR = RAW_DATA_DIR / "pfl"
FIGHTS_PATH = OUTPUT_DIR / "fights.csv"
FIGHTERS_PATH = OUTPUT_DIR / "fighters.csv"
RANKINGS_PATH = OUTPUT_DIR / "rankings.csv"
STATS_PATH = OUTPUT_DIR / "fighter_stats.csv"
# Bouts announced before pflmma.com lists them. The next scrape puts them back if the site still does not have the pairing.
ANNOUNCED_PATH = OUTPUT_DIR / "announced_fights.csv"
PHOTOS_DIR = BASE_DIR / "frontend" / "public" / "fighter-photos" / "pfl"
PHOTOS_WEB_PREFIX = "/fighter-photos/pfl/"

USER_AGENT = "FightIntelligenceBot/1.0 (+https://github.com/larissapavan; personal stats project)"
REQUEST_DELAY_SECONDS = 0.5
TIMEOUT_SECONDS = 30
RETRIES = 3
# Events fought inside this window are read again (late result edits, method corrections).
REFRESH_DAYS = 45
PHOTO_MAX_WIDTH = 300
# libwebp's slowest setting (6) takes seconds on these transparent PNGs for a few percent less size; 4 takes milliseconds.
PHOTO_WEBP_METHOD = 4

FIGHT_FIELDS = [
    "event_name", "event_date", "location", "event_url", "event_slug", "circuit", "fight_url", "card_order",
    "fighter_1", "fighter_2", "fighter_1_url", "fighter_2_url", "winner", "outcome",
    "weight_class", "stage", "title_fight", "method", "method_detail", "round", "time",
]
FIGHTER_FIELDS = [
    "name", "slug", "profile_url", "circuit", "nickname", "status", "career_record", "org_record",
    "wins", "losses", "draws", "no_contests", "age", "height_cm", "weight_lbs", "reach_cm", "leg_reach_cm",
    "hometown", "country", "country_code", "fighting_out_of", "camp", "weight_class", "headshot_url", "image_url",
    "first_fight_date", "last_fight_date", "checked",
]
RANKING_FIELDS = ["category", "is_p4p", "rank", "fighter", "rank_change", "status", "athlete_url"]
# What a fighter page prints for a season, label -> column. strikes ... takedowns are "landed / attempted" stored as "76/144"
# (the site's sub-counts do not always add up to the total, so nothing is derived from them); the zones are percentages.
SEASON_LABELS = {
    "max punch speed": "max_punch_speed_mph",
    "strikes": "strikes",
    "arm strikes": "arm_strikes",
    "leg strikes": "leg_strikes",
    "ground strikes": "ground_strikes",
    "takedowns": "takedowns",
    "inner zone": "inner_zone_pct",
    "outer zone": "outer_zone_pct",
}
STAT_FIELDS = ["slug", "season", *SEASON_LABELS.values(), "checked"]
SEASON_HEADING = re.compile(r"\b(\d{4})\s+PFL SEASON\b", re.IGNORECASE)
RATIO = re.compile(r"^(\d+)\s*/\s*(\d+)$")
SPEED = re.compile(r"^(\d+(?:\.\d+)?)\s*MPH$", re.IGNORECASE)
PERCENT = re.compile(r"^(\d+(?:\.\d+)?)\s*%$")

# profile URL family -> where the fighter competes
CIRCUITS = {
    "regular-fighter": "PFL",
    "wt-fighter": "PFL",
    "cs-fighter": "PFL Champions Series",
    "challenger-fighter": "PFL Challenger Series",
    "europe-fighter": "PFL Europe",
    "mena-fighter": "PFL MENA",
    "africa-fighter": "PFL Africa",
    "superfights-fighter": "PFL Super Fights",
}

# Longest first, so "Light Heavyweight" is not read as "Heavyweight" with a stage in front.
DIVISIONS = [
    "Women's Atomweight", "Women's Strawweight", "Women's Flyweight", "Women's Bantamweight", "Women's Featherweight", "Women's Lightweight",
    "Light Heavyweight", "Super Heavyweight", "Atomweight", "Flyweight", "Bantamweight", "Featherweight", "Lightweight",
    "Welterweight", "Middleweight", "Heavyweight", "Contract Weight", "Catchweight", "Catch Weight", "Open Weight",
]
TITLE_STAGE = re.compile(r"\b(championship|world title|finals?)\b", re.IGNORECASE)
IMAGE_PLACEHOLDER = re.compile(r"/default[-_a-z]*\.(?:png|jpg|webp)$", re.IGNORECASE)

MONTHS = {name: number for number, name in enumerate("jan feb mar apr may jun jul aug sep oct nov dec".split(), 1)}
DATE_PATTERN = re.compile(
    r"\b(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})(?:,?\s+(\d{4}))?", re.IGNORECASE
)


# --------------------------------------------------------------------------- fetching


class Fetcher:
    """GET with a delay between requests, a few retries and an optional on-disk page cache."""

    def __init__(self, delay: float = REQUEST_DELAY_SECONDS, cache_dir: Path | None = None) -> None:
        self.delay = delay
        self.cache_dir = cache_dir
        self.session = requests.Session()
        self.session.headers["User-Agent"] = USER_AGENT
        self.requests_made = 0
        if cache_dir:
            cache_dir.mkdir(parents=True, exist_ok=True)

    def _cache_path(self, url: str) -> Path | None:
        if not self.cache_dir:
            return None
        return self.cache_dir / (hashlib.sha1(url.encode()).hexdigest()[:20] + ".html")

    def get(self, url: str) -> str:
        cached = self._cache_path(url)
        if cached and cached.exists():
            return cached.read_text(encoding="utf-8")
        last_error: Exception | None = None
        for attempt in range(RETRIES):
            if self.requests_made:
                time.sleep(self.delay)
            self.requests_made += 1
            try:
                response = self.session.get(url, timeout=TIMEOUT_SECONDS)
                if response.status_code in (404, 410):  # a page the site links to but does not have: retrying will not help
                    raise RuntimeError(f"{url}: HTTP {response.status_code}")
                if response.status_code == 429:
                    time.sleep(10 * (attempt + 1))
                    last_error = RuntimeError(f"{url}: HTTP 429")
                    continue
                response.raise_for_status()
                response.encoding = "utf-8"
                if cached:
                    cached.write_text(response.text, encoding="utf-8")
                return response.text
            except requests.RequestException as error:
                last_error = error
                time.sleep(2 * (attempt + 1))
            except RuntimeError:
                raise
        raise RuntimeError(f"could not read {url}: {last_error}")


# --------------------------------------------------------------------------- small parsers


def clean(value: str | None) -> str:
    return re.sub(r"\s+", " ", (value or "").replace("\xa0", " ")).strip()


# A few pages carry the search-result title in og:title ("Ali Taleb PFL Fighter: Records, Stats & Career Highlights | PFL"):
# the name is what comes before "PFL Fighter".
PAGE_TITLE_TAIL = re.compile(r"\s+(?:PFL Fighter\b|Fighter Bio\s+[-–—]\s+PFL\b).*$", re.IGNORECASE)


# Tapology 147237 lists Makkasharip as "Artur", the name on his five PFL cards.
# https://www.tapology.com/fightcenter/fighters/147237-artur-zanyukov
PFL_CARD_NAMES = {"Makkasharip Zaynukov": "Artur Zaynukov"}


def clean_fighter_name(text: str | None) -> str:
    name = PAGE_TITLE_TAIL.sub("", clean(text)).strip()
    return PFL_CARD_NAMES.get(name, name)


def clean_nickname(text: str | None) -> str:
    """Nicknames come as "MAGIC" (quoted, in capitals) or as a placeholder ("Nickname"); the first is tidied, the second dropped."""
    nickname = clean(text).strip("\"'“”‘’ ")
    if nickname.lower() in {"nickname", "n/a", "na", "none", "tbd", "-"}:
        return ""
    return nickname.title() if nickname.isupper() and len(nickname) > 3 else nickname


def slug_of(url: str) -> str:
    return urlparse(url).path.rstrip("/").rsplit("/", 1)[-1]


def family_of(url: str) -> str:
    parts = urlparse(url).path.strip("/").split("/")
    return parts[0] if len(parts) > 1 else ""


def split_division(label: str) -> tuple[str, str]:
    """'Heavyweight Quarterfinal (265)' -> ('Heavyweight', 'Quarterfinal'); 'Light Heavyweight (205)' -> ('Light Heavyweight', '')."""
    text = clean(re.sub(r"\(\s*[\d.]+\s*\)", " ", label))
    text = re.sub(r"^PFL\s+", "", text)
    for division in DIVISIONS:
        found = re.search(re.escape(division), text, re.IGNORECASE)
        if found:
            stage = clean((text[: found.start()] + " " + text[found.end() :]).replace("  ", " "))
            # The site types some stages in capitals ("AMATEUR"); a mixed-case one ("1st Round") is left as written.
            return ("Catchweight" if division == "Catch Weight" else division), stage.title() if stage.isupper() else stage
    return text[:1].upper() + text[1:], ""


def is_title_stage(stage: str) -> bool:
    return bool(TITLE_STAGE.search(stage))


def parse_round_time(text: str) -> tuple[int | None, str]:
    """'R5, 5:00' / 'Rd 2 (4:07)' / 'Round 3 - 5:00' / '(5:00)' -> (round, time)."""
    found_round = re.search(r"\bR(?:d|ound)?\s*(\d)\b", text, re.IGNORECASE)
    found_time = re.search(r"\b(\d{1,2}:\d{2})\b", text)
    return (int(found_round.group(1)) if found_round else None, found_time.group(1) if found_time else "")


def normalize_method(text: str) -> tuple[str, str, int | None, str]:
    """Free-text method -> (code, detail, round, time) using the same codes as the UFC data (U-DEC, KO/TKO, SUB...).

    'TKO Round 3 - 4:07' -> ('KO/TKO', '', 3, '4:07'); 'Submission (Armbar)' -> ('SUB', 'Armbar', None, '')."""
    raw = clean(text)
    if raw.isdigit():  # the site sometimes types the round where the method goes
        return "", "", int(raw) if int(raw) < 10 else None, ""
    round_number, time_text = parse_round_time(raw)
    base = clean(re.sub(r"\bR(?:d|ound)?\s*\d\b.*$", "", raw, flags=re.IGNORECASE))
    detail_match = re.search(r"\(([^)]*)\)", base)
    detail = clean(detail_match.group(1)) if detail_match else ""
    lowered = re.sub(r"\([^)]*\)", "", base).lower()
    if not lowered:
        return "", "", round_number, time_text

    if "unanimous" in lowered:
        code = "U-DEC"
    elif "split" in lowered:
        code = "S-DEC"
    elif "majority" in lowered:
        code = "M-DEC"
    elif "decision" in lowered or (len(lowered) >= 2 and "decision".startswith(lowered)):
        code = "DEC"
    elif re.search(r"\b(ko|tko|knockout|stoppage|ko/tko|retirement|corner)\b", lowered) or "doctor" in lowered:
        code = "KO/TKO"
    elif re.search(r"submi|choke|armbar|triangle|kimura|guillotine|lock\b", lowered):
        code = "SUB"
        if not detail and not lowered.startswith("sub"):
            detail = clean(base.title())
    elif re.search(r"walkover|forfeit|withdr", lowered):
        code = "Walkover"
    elif re.search(r"\bdq\b|disqualif", lowered):
        code = "DQ"
    elif "no contest" in lowered or lowered == "nc":
        code = "NO CONTEST"
    elif "draw" in lowered:
        code = "Draw"
    else:  # a typo or a name typed in the wrong box: no method is better than a wrong one
        code, detail = "", ""
    return code, detail, round_number, time_text


def parse_record(text: str) -> tuple[int, int, int, int] | None:
    """'25-8-0' / '25-7-1 (1 NC)' -> (wins, losses, draws, no_contests)."""
    found = re.search(r"(\d+)\s*-\s*(\d+)(?:\s*-\s*(\d+))?", text or "")
    if not found:
        return None
    no_contests = re.search(r"(\d+)\s*NC", text or "", re.IGNORECASE)
    return int(found.group(1)), int(found.group(2)), int(found.group(3) or 0), int(no_contests.group(1)) if no_contests else 0


def parse_height_cm(text: str) -> float | None:
    found = re.search(r"(\d)\s*['’]\s*(\d{1,2})?", text or "")
    if not found:
        return None
    return round((int(found.group(1)) * 12 + int(found.group(2) or 0)) * 2.54, 1)


def parse_inches_cm(text: str) -> float | None:
    found = re.search(r"(\d+(?:\.\d+)?)", text or "")
    return round(float(found.group(1)) * 2.54, 1) if found else None


def parse_number(text: str) -> float | None:
    found = re.search(r"(\d+(?:\.\d+)?)", text or "")
    return float(found.group(1)) if found else None


# --------------------------------------------------------------------------- events


def parse_event_links(html: str) -> list[str]:
    """Event slugs linked from the events page or listed in the sitemap, in page order."""
    slugs: list[str] = []
    for found in re.finditer(r"/event/([A-Za-z0-9_-]+)(?=[\"'<\s?#/]|$)", html):
        if found.group(1) not in slugs:
            slugs.append(found.group(1))
    return slugs


def _json_ld_event(soup: BeautifulSoup) -> dict | None:
    for script in soup.find_all("script", type="application/ld+json"):
        try:
            data = json.loads(script.string or "")
        except json.JSONDecodeError:
            continue
        for node in data.get("@graph", [data]) if isinstance(data, dict) else []:
            if node.get("@type") == "SportsEvent" and "/event/" in str(node.get("url", "")):
                return node
    return None


def visible_event_date(soup: BeautifulSoup, near: date | None) -> date | None:
    """The date printed in the page header. Older events print a year ('Thursday Jun 7, 2018'); newer ones do not, so
    the year is the one that puts the date closest to the JSON-LD date."""
    body = soup.body or soup
    for tag in body(["script", "style", "svg"]):
        tag.decompose()
    text = body.get_text("\n", strip=True)
    start = text.find("EVENT INFO")
    found = DATE_PATTERN.search(text[start : start + 600] if start >= 0 else text[:2000])
    if not found:
        return None
    month, day = MONTHS.get(found.group(1).lower()), int(found.group(2))
    if not month:
        return None
    years = [int(found.group(3))] if found.group(3) else [(near.year + shift) if near else date.today().year for shift in (-1, 0, 1)]
    candidates = []
    for year in years:
        try:
            candidates.append(date(year, month, day))
        except ValueError:
            continue
    if not candidates:
        return None
    return min(candidates, key=lambda candidate: abs((candidate - near).days)) if near else candidates[0]


def parse_fight_description(description: str, fighter_1: str, fighter_2: str) -> dict:
    """JSON-LD fight description: 'Winner: A by Decision', 'Winner: A' or 'A vs B - Welterweight Semifinal'."""
    text = clean(description)
    result = {"winner": "", "outcome": "", "method": "", "method_detail": "", "round": None, "time": "", "weight_class": "", "stage": ""}
    won = re.match(r"Winner:\s*(.+?)(?:\s+by\s+(.*))?$", text, re.IGNORECASE)
    if won:
        names = {name_key(fighter_1): fighter_1, name_key(fighter_2): fighter_2}
        result["winner"] = names.get(name_key(clean_fighter_name(won.group(1))), "")
        result["outcome"] = "win" if result["winner"] else ""
        code, detail, round_number, time_text = normalize_method(won.group(2) or "")
        result.update(method=code, method_detail=detail, round=round_number, time=time_text)
        return result
    if re.match(r"(draw|no contest)", text, re.IGNORECASE):
        code, *_ = normalize_method(text)
        result.update(outcome="draw" if code == "Draw" else "no_contest", method=code)
        return result
    label = text.split(" - ", 1)[1] if " - " in text else ""
    if label:
        result["weight_class"], result["stage"] = split_division(label)
    return result


def parse_event_page(html: str, url: str) -> dict | None:
    """One event with all its bouts, or None when the page has no event data."""
    soup = BeautifulSoup(html, "html.parser")
    node = _json_ld_event(soup)
    if node is None:
        return None
    try:
        json_date = date.fromisoformat(str(node.get("startDate", ""))[:10])
    except ValueError:
        json_date = None
    event_date = visible_event_date(BeautifulSoup(html, "html.parser"), json_date) or json_date
    if event_date is None:
        return None

    slug = slug_of(url)
    location = clean((node.get("location") or {}).get("name") or node.get("description"))
    fights: list[dict] = []
    for index, sub in enumerate(node.get("subEvent", [])):
        competitors = sub.get("competitor", [])
        if len(competitors) != 2:
            continue
        fighter_1, fighter_2 = clean_fighter_name(competitors[0]["name"]), clean_fighter_name(competitors[1]["name"])
        fight = {
            "fighter_1": fighter_1,
            "fighter_2": fighter_2,
            "fighter_1_url": competitors[0].get("url", ""),
            "fighter_2_url": competitors[1].get("url", ""),
            "fight_url": str(sub.get("@id") or f"{url}#bout-{index}"),
            **parse_fight_description(sub.get("description", ""), fighter_1, fighter_2),
        }
        fights.append(fight)

    families = Counter(
        family_of(fight[key]) for fight in fights for key in ("fighter_1_url", "fighter_2_url") if family_of(fight[key]) in CIRCUITS
    )
    circuit = CIRCUITS[families.most_common(1)[0][0]] if families else ""
    return {
        "slug": slug,
        "name": clean(node.get("name")),
        "date": event_date,
        "starts_at": structured_event_start(node.get("startDate"), event_date),
        "location": location,
        "url": url,
        "circuit": circuit,
        "fights": fights,
    }


# --------------------------------------------------------------------------- fighters


def _text_after(soup: BeautifulSoup, label: str) -> str:
    """'FROM <span>USA</span>' style blocks: the span text of the heading that starts with the label."""
    for heading in soup.find_all(["h4", "h3"]):
        own = clean(heading.find(string=True, recursive=False))
        if own.upper().startswith(label):
            span = heading.find("span")
            return clean(span.get_text()) if span else ""
    return ""


def _info_box(soup: BeautifulSoup, label: str) -> str:
    for box in soup.select(".fighter-info-box"):
        caption = box.find("h4")
        if caption and clean(caption.get_text()).upper() == label:
            value = box.find("h3")
            return clean(value.get_text()) if value else ""
    return ""


def parse_fighter_fight_rows(soup: BeautifulSoup, last_name: str) -> list[dict]:
    """The fights listed on a fighter page, each tied to its event page and opponent."""
    rows: list[dict] = []
    seen: set[tuple[str, str]] = set()
    own = name_key(last_name)
    for row in soup.select("div.upcoming-fighter-row"):
        link = row.select_one("a[href*='/event/']")
        if link is None:
            continue
        event_slug = slug_of(link["href"])
        sides = [clean(h.get_text()) for h in row.select("h4.d-md-none") if clean(h.get_text()) and clean(h.get_text()).upper() != "VS"]
        if len(sides) < 2:
            sides = [clean(h.get_text()) for h in row.select("h4") if clean(h.get_text())]
        opponents = [side for side in sides if name_key(side) != own] or sides[-1:]
        opponent = opponents[0] if opponents else ""
        if (event_slug, name_key(opponent)) in seen:
            continue
        seen.add((event_slug, name_key(opponent)))
        headings = [clean(h.get_text(" ")) for h in row.select("h5")]
        weight_class, stage = split_division(headings[1] if len(headings) > 1 else "")
        method_text = clean(" ".join(w.get_text(" ") for w in row.select(".winBy")[:1]))
        round_text = clean(" ".join(w.get_text(" ") for w in row.select(".roundTime")[:1]))
        code, detail, round_a, time_a = normalize_method(method_text)
        round_b, time_b = parse_round_time(round_text)
        rows.append(
            {
                "event_slug": event_slug,
                "opponent_surname": opponent,
                "weight_class": weight_class,
                "stage": stage,
                "method": code,
                "method_detail": detail,
                "round": round_b or round_a,
                "time": time_b or time_a,
                "images": [img.get("src", "") for img in row.select("img[alt='Fighter Headshot']")][:2],
                "left_surname": sides[0] if sides else "",
            }
        )
    return rows


def season_value(column: str, text: str) -> str:
    """One printed value in its stored form, or "" for a dash or anything that is not in a shape we know."""
    text = clean(text)
    if column.endswith("_mph"):
        match = SPEED.match(text)
        return match.group(1) if match else ""
    if column.endswith("_pct"):
        match = PERCENT.match(text)
        return match.group(1) if match else ""
    match = RATIO.match(text)
    return f"{match.group(1)}/{match.group(2)}" if match else ""


def parse_season_stats(soup: BeautifulSoup) -> list[dict]:
    """The "<year> PFL SEASON" blocks of a fighter page, newest first; a season in which the site prints only dashes is left out."""
    seasons: dict[str, dict] = {}
    for heading in soup.find_all("h6"):
        match = SEASON_HEADING.search(heading.get_text(" "))
        if not match or match.group(1) in seasons:
            continue
        values: dict[str, str] = {}
        label = ""
        for element in heading.find_all_next(["h5", "h6"]):
            if element.name == "h6":
                break
            text = clean(element.get_text(" "))
            if label:
                values[SEASON_LABELS[label]] = season_value(SEASON_LABELS[label], text)
                label = ""
            elif text.lower() in SEASON_LABELS:
                label = text.lower()
            if len(values) == len(SEASON_LABELS):
                break
        if any(values.values()):
            seasons[match.group(1)] = {"season": match.group(1), **{column: values.get(column, "") for column in SEASON_LABELS.values()}}
    return sorted(seasons.values(), key=lambda row: row["season"], reverse=True)


def parse_fighter_page(html: str, url: str) -> dict | None:
    """A fighter profile plus his or her fight rows; None when the page is not a fighter profile."""
    soup = BeautifulSoup(html, "html.parser")
    title = soup.find("meta", property="og:title")
    name = clean_fighter_name((title or {}).get("content", "").split("|")[0]) if title else ""
    banner = soup.select_one(".fighter-dl-inner")
    if not name or banner is None:
        return None

    last_name = clean(banner.find("h2").get_text()) if banner.find("h2") else name.split()[-1]
    nickname_tag = banner.select_one("h4.mt-2")
    records = {clean(h.get_text()).split(":")[0]: clean(h.get_text()).split(":", 1)[1] for h in banner.find_all("h4") if ":" in h.get_text()}
    career = parse_record(records.get("Career Record", ""))
    flag = soup.select_one("img[src*='/flags/backdrops/']")
    flag_match = re.search(r"/([A-Za-z-]+)_BACKDROP", flag.get("src", "")) if flag else None
    hometown = _text_after(soup, "FROM")
    code = (flag_match.group(1).lower() if flag_match else "") or country_code(hometown) or ""
    page_text = soup.get_text(" ", strip=True)
    fight_rows = parse_fighter_fight_rows(soup, last_name)
    headshot = own_headshot(fight_rows, last_name)
    height_text = _info_box(soup, "HEIGHT")

    return {
        "profile": {
            "name": name,
            "slug": slug_of(url),
            "profile_url": url,
            "circuit": CIRCUITS.get(family_of(url), ""),
            "nickname": clean_nickname(nickname_tag.get_text()) if nickname_tag else "",
            "status": "inactive" if "NOT FIGHTING" in page_text else "active",
            "career_record": clean(records.get("Career Record", "")),
            "org_record": clean(records.get("PFL Record", "")),
            "wins": career[0] if career else "",
            "losses": career[1] if career else "",
            "draws": career[2] if career else "",
            "no_contests": career[3] if career else "",
            "age": parse_number(_info_box(soup, "AGE")) or "",
            "height_cm": parse_height_cm(height_text) or "",
            "weight_lbs": parse_number(_info_box(soup, "WEIGHT")) or "",
            "reach_cm": parse_inches_cm(_info_box(soup, "ARM REACH")) or "",
            "leg_reach_cm": parse_inches_cm(_info_box(soup, "LEG REACH")) or "",
            "hometown": hometown,
            "country": english_name(code) or "",
            "country_code": code,
            "fighting_out_of": _text_after(soup, "FIGHTING OUT OF"),
            "camp": _text_after(soup, "FIGHT CAMP"),
            "weight_class": fight_rows[0]["weight_class"] if fight_rows else split_division(_division_header(soup))[0],
            "headshot_url": headshot,
        },
        "last_name": last_name,
        "fights": fight_rows,
        "season_stats": parse_season_stats(soup),
    }


def own_headshot(rows: list[dict], last_name: str) -> str:
    """The fighter's own photo from the fight rows, which show both fighters.

    The fighter is in every row while opponents are not, so the most repeated image is the fighter's. Rows where the
    two surnames differ also tell which side is the fighter, which settles a profile with a single fight."""
    own = name_key(last_name)
    counts: Counter[str] = Counter()
    for row in rows:
        images = row.get("images", [])
        if len(images) != 2:
            continue
        sides = [name_key(row["left_surname"]), name_key(row["opponent_surname"])]
        if sides[0] != sides[1] and own in sides:
            side_image = images[0] if sides[0] == own else images[1]
        else:
            continue
        counts[side_image] += 1
    if not counts:
        counts.update(image for row in rows for image in row.get("images", []))
    for image, _ in counts.most_common():
        if image and not IMAGE_PLACEHOLDER.search(image):
            return image
    return ""


def _division_header(soup: BeautifulSoup) -> str:
    """Regular-season profiles print 'Heavyweight (265)' under the name."""
    for heading in soup.select(".fighter-dl-inner h4, .fighter-dl-inner h5, .fighter-dl-inner h3"):
        text = clean(heading.get_text())
        if re.search(r"\(\s*\d+\s*\)", text):
            return text
    return ""


# --------------------------------------------------------------------------- rankings


def parse_rankings(html: str) -> list[dict]:
    """Rows in the layout of data/raw/rankings.csv: rank 0 is the champion, with status champion/interim/vacant."""
    soup = BeautifulSoup(html, "html.parser")
    rows: list[dict] = []
    for box in soup.select(".rankings-box"):
        heading = box.select_one(".ranking-title h5")
        if heading is None:
            continue
        title = clean(heading.get_text())
        is_p4p = "P4P" in title.upper()
        category = "Pound-for-Pound (Men's)" if is_p4p and "MEN" in title.upper() and "WOMEN" not in title.upper() else (
            "Pound-for-Pound (Women's)" if is_p4p else split_division(title)[0] or title.title()
        )

        if not is_p4p:
            name_tag = box.select_one("h4.mb-2")
            vacant = box.select_one(".top-img-box.is-vacant") is not None
            champion = clean(name_tag.get_text(" ")) if name_tag else ""
            if champion or vacant:
                rows.append(
                    {
                        "category": category, "is_p4p": False, "rank": 0, "fighter": "" if vacant else champion,
                        "rank_change": "", "status": "vacant" if vacant else "champion", "athlete_url": "",
                    }
                )
        for line in box.select(".ranking-line"):
            label = clean((line.select_one(".black-box") or line).get_text())
            name = clean((line.select_one("h6") or line).get_text())
            if not name:
                continue
            movement = line.select_one(".movement-col")
            move_text = clean(movement.get_text()) if movement else ""
            arrow = movement.select_one(".movement-arrow") if movement else None
            change = ""
            if arrow is not None and move_text.isdigit():
                change = ("up" if "positive" in arrow.get("class", []) else "down") + f" {move_text}"
            elif move_text.upper() == "NR":
                change = "new"
            if label.isdigit():
                rows.append(
                    {
                        "category": category, "is_p4p": is_p4p, "rank": int(label), "fighter": name,
                        "rank_change": change, "status": "", "athlete_url": "",
                    }
                )
            elif label.upper() in {"IC", "C"} and not is_p4p:
                rows.append(
                    {
                        "category": category, "is_p4p": False, "rank": 0, "fighter": name,
                        "rank_change": "", "status": "interim" if label.upper() == "IC" else "champion", "athlete_url": "",
                    }
                )
    return rows


def rankings_problem(rows: list[dict], previous_rows: int = 0) -> str | None:
    """Why a scraped rankings table should not replace the stored one (None = it is fine)."""
    if not rows:
        return "the rankings page returned zero rows"
    categories = {row["category"] for row in rows}
    if len(categories) < 5:
        return f"only {len(categories)} categories found"
    if previous_rows and len(rows) < previous_rows * 0.6:
        return f"rows dropped from {previous_rows} to {len(rows)}"
    return None


def preserve_incomplete_divisions(fresh: list[dict], stored: list[dict]) -> tuple[list[dict], list[str]]:
    """Keep a stored division together when the official page omits some of its positions."""
    current: dict[str, list[dict]] = {}
    previous: dict[str, list[dict]] = {}
    for row in fresh:
        current.setdefault(row["category"], []).append(row)
    for row in stored:
        previous.setdefault(row["category"], []).append(row)

    kept: list[str] = []
    merged: list[dict] = []
    for category in dict.fromkeys([*current, *previous]):
        rows = current.get(category, [])
        old = previous.get(category, [])
        ranks = [int(row["rank"]) for row in rows if int(row["rank"]) > 0]
        names = [name_key(row["fighter"]) for row in rows if row["fighter"]]
        titles = [row for row in rows if int(row["rank"]) == 0 and row["status"] != "interim"]
        had_title = any(int(row["rank"]) == 0 and row["status"] != "interim" for row in old)
        old_ranks = {int(row["rank"]) for row in old if int(row["rank"]) > 0}
        if (not rows or not old_ranks.issubset(ranks) or (had_title and not titles)
                or len(titles) > 1 or len(set(ranks)) != len(ranks) or len(set(names)) != len(names)):
            kept.append(category)
            merged.extend(old)
        else:
            merged.extend(rows)
    return merged, kept


# --------------------------------------------------------------------------- assembling


def to_iso(value: date | str) -> str:
    return value.isoformat() if isinstance(value, date) else str(value)


def fight_rows_from_event(event: dict) -> list[dict]:
    rows = []
    for order, fight in enumerate(event["fights"]):
        stage = fight["stage"]
        rows.append(
            {
                "event_name": event["name"],
                "event_date": to_iso(event["date"]),
                "starts_at": event.get("starts_at", ""),
                "location": event["location"],
                "event_url": event["url"],
                "event_slug": event["slug"],
                "circuit": event["circuit"],
                "fight_url": fight["fight_url"],
                "card_order": order,
                "fighter_1": fight["fighter_1"],
                "fighter_2": fight["fighter_2"],
                "fighter_1_url": fight["fighter_1_url"],
                "fighter_2_url": fight["fighter_2_url"],
                "winner": fight["winner"],
                "outcome": fight["outcome"],
                "weight_class": fight["weight_class"],
                "stage": stage,
                "title_fight": "true" if is_title_stage(stage) else "",
                "method": fight["method"],
                "method_detail": fight["method_detail"],
                "round": "" if fight["round"] is None else fight["round"],
                "time": fight["time"],
            }
        )
    return rows


def merge_fighter_details(fights: list[dict], details: dict[str, list[dict]]) -> int:
    """Fill weight class, stage, round and time from the fighter pages. Returns how many bouts were enriched."""
    enriched = 0
    for fight in fights:
        candidates = details.get(fight["event_slug"], [])
        match = next(
            (
                row for row in candidates
                if row["_owner"] in (name_key(fight["fighter_1"]), name_key(fight["fighter_2"]))
                and _surname_matches(row["opponent_surname"], fight["fighter_2"] if row["_owner"] == name_key(fight["fighter_1"]) else fight["fighter_1"])
            ),
            None,
        )
        if match is None:
            continue
        enriched += 1
        for key in ("weight_class", "stage"):
            if match[key] and not fight[key]:
                fight[key] = match[key]
        if match["method"] and (not fight["method"] or fight["method"] == "DEC" and match["method"] != "DEC"):
            fight["method"] = match["method"]
        if match["method_detail"] and not fight["method_detail"]:
            fight["method_detail"] = match["method_detail"]
        if match["round"] and not fight["round"]:
            fight["round"] = match["round"]
        if match["time"] and not fight["time"]:
            fight["time"] = match["time"]
        fight["title_fight"] = "true" if is_title_stage(fight["stage"]) else ""
    return enriched


def fill_missing_weight_classes(fights: list[dict], fighters: dict[str, dict]) -> int:
    """Some early regular-season bouts are on no fighter page. When both fighters' profiles name the same division, that
    is the bout's division. Returns how many bouts it filled."""
    by_name = {name_key(profile["name"]): profile["weight_class"] for profile in fighters.values() if profile.get("weight_class")}
    filled = 0
    for fight in fights:
        if fight["weight_class"]:
            continue
        first, second = by_name.get(name_key(fight["fighter_1"])), by_name.get(name_key(fight["fighter_2"]))
        if first and first == second:
            fight["weight_class"] = first
            filled += 1
    return filled


def _surname_matches(surname: str, full_name: str) -> bool:
    surname_key, full_key = name_key(surname), name_key(full_name)
    return bool(surname_key) and set(surname_key.split()) <= set(full_key.split())


def is_settled(fights: list[dict]) -> bool:
    return bool(fights) and all(fight["outcome"] for fight in fights)


def is_reviewed_card(fights: list[dict]) -> bool:
    """A completed card imported from Sherdog has already been checked against the promoter's card."""
    return is_settled(fights) and all(
        row["fight_url"].startswith("https://www.sherdog.com/events/") for row in fights
    )


# --------------------------------------------------------------------------- photos


def attach_local_photos(fighters: list[dict]) -> None:
    """Point every fighter at the photo in frontend/public/fighter-photos/pfl when there is one (the CSV is rebuilt from the
    profile pages on every run, so the link is made again each time)."""
    for fighter in fighters:
        fighter["image_url"] = f"{PHOTOS_WEB_PREFIX}{fighter['slug']}.webp" if (PHOTOS_DIR / f"{fighter['slug']}.webp").exists() else ""


def download_photos(fighters: list[dict], fetcher: Fetcher, limit: int) -> int:
    """Re-encode headshots as small WebP files. Only fighters with a real (non placeholder) photo and no local copy."""
    from scripts.download_fighter_photos import to_webp

    PHOTOS_DIR.mkdir(parents=True, exist_ok=True)
    done = 0
    for fighter in fighters:
        target = PHOTOS_DIR / f"{fighter['slug']}.webp"
        if fighter["headshot_url"] and not target.exists() and done < limit:
            try:
                time.sleep(fetcher.delay)
                response = fetcher.session.get(fighter["headshot_url"], timeout=TIMEOUT_SECONDS)
                response.raise_for_status()
                target.write_bytes(to_webp(response.content, max_width=PHOTO_MAX_WIDTH, method=PHOTO_WEBP_METHOD))
                done += 1
            except Exception as error:  # noqa: BLE001 - a missing photo must not stop the refresh
                print(f"[warn] photo for {fighter['name']}: {error}")
    return done


# --------------------------------------------------------------------------- main


def load_rows(path: Path) -> list[dict]:
    return load_csv(path)[1] if path.exists() else []


def include_announced(fights: list[dict], announced: list[dict]) -> list[dict]:
    """Keep pairings that were announced before the event page listed them.

    A pairing already on the scraped card is left to the site. Anything else is appended, so a refresh does not
    drop a bout that pflmma.com has not published yet.
    """
    known = {tuple(sorted((name_key(row["fighter_1"]), name_key(row["fighter_2"])))) for row in fights}
    extra = []
    for row in announced:
        if not row.get("fighter_1") or not row.get("fighter_2"):
            continue
        key = tuple(sorted((name_key(row["fighter_1"]), name_key(row["fighter_2"]))))
        if key in known:
            continue
        known.add(key)
        extra.append({field: row.get(field, "") for field in FIGHT_FIELDS})
    return extra + fights


def discover_events(fetcher: Fetcher, previous: dict[str, list[dict]]) -> list[str]:
    """Use either official index and retain unlisted upcoming cards during an outage."""
    slugs: dict[str, None] = {}
    degraded = False
    for url in (EVENTS_URL, SITEMAP_URL):
        try:
            found = parse_event_links(fetcher.get(url))
            if not found:
                raise RuntimeError("no event links")
        except RuntimeError as exc:
            degraded = True
            print(f"::warning::PFL index unavailable at {url}: {exc}")
        else:
            slugs.update(dict.fromkeys(found))
    if not slugs:
        raise RuntimeError("Neither official PFL event index returned cards")
    if degraded:
        for slug, bouts in previous.items():
            if any(not bout.get("outcome") for bout in bouts):
                slugs.setdefault(slug, None)
    return list(slugs)


def read_event_cards(
    fetcher: Fetcher, slugs: list[str], old_by_event: dict[str, list[dict]], today: date, *, full: bool,
) -> tuple[list[dict], list[dict]]:
    window_start = today - timedelta(days=REFRESH_DAYS)
    listed = set(slugs)
    reviewed = {slug for slug, rows in old_by_event.items() if is_reviewed_card(rows)}
    # The promoter can remove historical cards from both the listing and the sitemap.
    reused = [
        row for slug, rows in old_by_event.items()
        if slug in reviewed or (slug not in listed and any(fight["outcome"] for fight in rows))
        for row in rows
    ]
    fights = []
    for slug in slugs:
        if slug in reviewed:
            continue
        previous = old_by_event.get(slug, [])
        if previous and not full and date.fromisoformat(previous[0]["event_date"]) < window_start and is_settled(previous):
            reused.extend(previous)
            continue
        url = f"{BASE_URL}/event/{slug}"
        event = parse_event_page(fetcher.get(url), url)
        fresh = fight_rows_from_event(event) if event is not None else []
        if sum(bool(row["outcome"]) for row in fresh) < sum(bool(row["outcome"]) for row in previous):
            print(f"[warn] {slug}: fewer results on the event page; kept the stored card")
            reused.extend(previous)
            continue
        if event is None:
            print(f"[warn] {slug}: no event data on the page; retained any previous card")
            reused.extend(previous)
        fights.extend(fresh)
    return fights, reused


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--dry-run", action="store_true", help="parse and report, write nothing")
    parser.add_argument("--full", action="store_true", help="re-read every event and fighter page")
    parser.add_argument("--photos", action="store_true", help="download headshots as WebP into frontend/public/fighter-photos/pfl")
    parser.add_argument("--limit", type=int, default=400, help="max photos to download in one run (default 400)")
    parser.add_argument("--stats-only", action="store_true", help="read only the fighter pages never read for season stats and write fighter_stats.csv alone (about 10 minutes the first time)")
    parser.add_argument("--max-fighters", type=int, help="stop reading fighter pages after this many (testing)")
    parser.add_argument("--delay", type=float, default=REQUEST_DELAY_SECONDS)
    parser.add_argument("--cache-dir", type=Path, help="keep downloaded pages here so an interrupted run can resume")
    args = parser.parse_args(argv)

    fetcher = Fetcher(delay=args.delay, cache_dir=args.cache_dir)
    today = date.today()
    if args.stats_only:
        return read_stats_only(fetcher, today.isoformat(), args.full, args.max_fighters, args.dry_run)
    old_fights = load_rows(FIGHTS_PATH)
    old_fighters = {row["slug"]: row for row in load_rows(FIGHTERS_PATH)}
    old_by_event: dict[str, list[dict]] = {}
    for row in old_fights:
        old_by_event.setdefault(row["event_slug"], []).append(row)

    # 1. events: the listing (upcoming first) and the sitemap (all of them)
    slugs = discover_events(fetcher, old_by_event)
    print(f"[info] {len(slugs)} event pages listed")

    fights, reused = read_event_cards(fetcher, slugs, old_by_event, today, full=args.full)
    print(f"[info] {len({row['event_slug'] for row in fights})} events read, {len({row['event_slug'] for row in reused})} reused from {FIGHTS_PATH.name}")

    # 2. fighters: the ones on the events read now, new ones, and the ranked ones
    rankings_html = fetcher.get(RANKINGS_URL)
    rankings = parse_rankings(rankings_html)
    stored_rankings = load_rows(RANKINGS_PATH)
    problem = rankings_problem(rankings, previous_rows=len(stored_rankings))
    if problem:
        print(f"::warning title=PFL rankings::Official table not accepted, kept the published rankings ({problem}).")
        rankings = []
    else:
        rankings, kept = preserve_incomplete_divisions(rankings, stored_rankings)
        if kept:
            print(f"::warning title=PFL rankings::Official table incomplete, kept the published divisions: {', '.join(kept)}.")
        else:
            print(f"::notice title=PFL rankings::Official table verified: {len(rankings)} positions in {len({row['category'] for row in rankings})} ranking lists.")

    wanted: dict[str, str] = {}  # profile url -> name
    fresh = {id(fight) for fight in fights}
    for fight in fights + reused:
        for side in ("fighter_1", "fighter_2"):
            url = fight[f"{side}_url"]
            if url and (id(fight) in fresh or slug_of(url) not in old_fighters):
                wanted.setdefault(url, fight[side])
    if args.full:
        for fight in reused:
            for side in ("fighter_1", "fighter_2"):
                if fight[f"{side}_url"]:
                    wanted.setdefault(fight[f"{side}_url"], fight[side])
    ranked = {name_key(row["fighter"]) for row in rankings if row["fighter"]}
    by_name_url = {name_key(name): url for url, name in wanted.items()}
    known_urls = {row["profile_url"]: row for row in old_fighters.values()}
    for key in ranked:
        url = by_name_url.get(key) or next((u for u, row in known_urls.items() if name_key(row["name"]) == key), None)
        if url:
            wanted.setdefault(url, key)

    old_stats = load_rows(STATS_PATH)

    profiles: dict[str, dict] = {}
    season_stats: dict[str, list[dict]] = {}
    fight_counts: dict[str, int] = {}
    details: dict[str, list[dict]] = {}
    failures: list[str] = []
    for count, url in enumerate(wanted, 1):
        if args.max_fighters and count > args.max_fighters:
            break
        try:
            parsed = parse_fighter_page(fetcher.get(url), url)
        except RuntimeError as error:
            failures.append(str(error))
            continue
        if parsed is None:
            failures.append(f"{url}: not a fighter profile")
            continue
        profile = parsed["profile"]
        profile["checked"] = today.isoformat()
        # A fighter can have a page in two sections of the site (regular season and world tournament...): keep the fuller one.
        if profile["slug"] in profiles and len(parsed["fights"]) < fight_counts[profile["slug"]]:
            continue
        profiles[profile["slug"]] = profile
        season_stats[profile["slug"]] = parsed["season_stats"]
        fight_counts[profile["slug"]] = len(parsed["fights"])
        owner = name_key(profile["name"])
        for row in parsed["fights"]:
            details.setdefault(row["event_slug"], []).append({**row, "_owner": owner})
        if count % 100 == 0:
            print(f"[info] {count}/{len(wanted)} fighter pages")

    enriched = merge_fighter_details(fights, details)
    print(f"[info] {len(profiles)} fighter pages read, {enriched}/{len(fights)} bouts enriched, {len(failures)} failures")
    for failure in failures[:10]:
        print(f"[warn] {failure}")

    # 3. combine with what was stored before
    all_fights = include_announced(fights + reused, load_rows(ANNOUNCED_PATH))
    # Newest event first; inside an event the order of the card (main event first) is kept.
    all_fights.sort(key=lambda row: int(row["card_order"] or 0))
    all_fights.sort(key=lambda row: (row["event_date"], row["event_slug"]), reverse=True)
    fighters = {**old_fighters, **profiles}
    print(f"[info] weight class filled from the profiles for {fill_missing_weight_classes(all_fights, fighters)} bouts")
    _fill_fight_dates(fighters.values(), all_fights, today.isoformat())
    ordered_fighters = sorted(fighters.values(), key=lambda row: ascii_name(row["name"]).lower())

    if args.photos and not args.dry_run:
        print(f"[info] photos downloaded: {download_photos(ordered_fighters, fetcher, args.limit)}")
    attach_local_photos(ordered_fighters)

    upcoming = sorted({row["event_slug"] for row in all_fights if row["event_date"] >= today.isoformat()})
    print(f"[info] {len(all_fights)} bouts in {len({r['event_slug'] for r in all_fights})} events, {len(ordered_fighters)} fighters, "
          f"{len(upcoming)} upcoming events, {len(rankings)} ranking rows")
    if not all_fights or not ordered_fighters:
        print("[error] nothing parsed; files left untouched")
        return 1
    if args.dry_run:
        print("[dry-run] nothing written")
        return 0

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    save_csv(FIGHTS_PATH, [*FIGHT_FIELDS, "starts_at"], all_fights)
    save_csv(FIGHTERS_PATH, FIGHTER_FIELDS, ordered_fighters)
    stat_rows = merge_season_stats(old_stats, season_stats, today.isoformat(), {row["slug"] for row in ordered_fighters})
    if stat_rows:
        save_csv(STATS_PATH, STAT_FIELDS, stat_rows)
        print(f"[info] season stats for {len({row['slug'] for row in stat_rows if row['season']})} fighters, {len(stat_rows)} rows")
    if rankings:
        save_csv(RANKINGS_PATH, RANKING_FIELDS, rankings)
    return 0


def merge_season_stats(old: list[dict], read: dict[str, list[dict]], today: str, slugs: set[str]) -> list[dict]:
    """The stored stats with the fighters read now replaced. A fighter read with no stats gets one row with an empty season,
    which only records that the page was looked at."""
    kept = [row for row in old if row["slug"] not in read and row["slug"] in slugs]
    fresh: list[dict] = []
    for slug, seasons in read.items():
        if seasons:
            fresh.extend({"slug": slug, **season, "checked": today} for season in seasons)
        else:
            fresh.append({"slug": slug, "season": "", **{column: "" for column in SEASON_LABELS.values()}, "checked": today})
    return sorted(kept + fresh, key=lambda row: (row["slug"], -int(row["season"] or 0)))


def read_stats_only(fetcher: Fetcher, today: str, everyone: bool, limit: int | None, dry_run: bool) -> int:
    """Read the fighter pages of the fighters in fighters.csv that have no row in fighter_stats.csv yet (all of them with
    --full) and write fighter_stats.csv alone: no event, fight or fighter file is touched."""
    fighters = load_rows(FIGHTERS_PATH)
    old_stats = load_rows(STATS_PATH)
    have = {row["slug"] for row in old_stats}
    targets = [row for row in fighters if row.get("profile_url") and (everyone or row["slug"] not in have)]
    if limit:
        targets = targets[:limit]
    print(f"[info] {len(targets)} fighter pages to read for season stats")
    read: dict[str, list[dict]] = {}
    failures = 0
    for count, row in enumerate(targets, 1):
        try:
            parsed = parse_fighter_page(fetcher.get(row["profile_url"]), row["profile_url"])
        except RuntimeError as error:
            failures += 1
            print(f"[warn] {error}")
            continue
        # A page that is not a fighter profile any more says nothing about the stats: leave the fighter for the next run.
        if parsed is not None:
            read[row["slug"]] = parsed["season_stats"]
        if count % 100 == 0:
            print(f"[info] {count}/{len(targets)} fighter pages")
    rows = merge_season_stats(old_stats, read, today, {row["slug"] for row in fighters})
    with_stats = len({row["slug"] for row in rows if row["season"]})
    print(f"[info] {len(read)} pages read ({failures} failures): {with_stats} fighters with season stats, {len(rows)} rows")
    if dry_run:
        print("[dry-run] nothing written")
        return 0
    if rows:
        OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
        save_csv(STATS_PATH, STAT_FIELDS, rows)
    return 0


def _fill_fight_dates(fighters, fights: list[dict], today: str) -> None:
    """First and last bout date of every fighter, read from the stored fights. Bouts still to come do not count."""
    dates: dict[str, list[str]] = {}
    for row in fights:
        if row["event_date"] >= today:
            continue
        for side in ("fighter_1", "fighter_2"):
            dates.setdefault(name_key(row[side]), []).append(row["event_date"])
    for fighter in fighters:
        own = sorted(dates.get(name_key(fighter["name"]), []))
        fighter["first_fight_date"] = own[0] if own else ""
        fighter["last_fight_date"] = own[-1] if own else ""


if __name__ == "__main__":
    sys.exit(main())
