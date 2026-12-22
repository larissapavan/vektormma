"""Fighters, events and rankings of every organisation other than the UFC.

The UFC has its own, richer pipeline (catalog_service, events_service...). Every other organisation is described by
three CSV files in data/raw/<org>/, written by its scraper (scripts/scrape_pfl.py is the first one):

    fights.csv    one row per bout, announced or fought, with the event on every row
    fighters.csv  one row per fighter
    rankings.csv  divisional rankings; rank 0 is the champion

Adding an organisation means writing a scraper that produces those files and adding an entry to ORGS.
"""

from __future__ import annotations

import csv
import re
import threading
import unicodedata
from dataclasses import dataclass
from datetime import date
from functools import cache
from pathlib import Path
from typing import Any

from src.ufc_predictor.event_time import venue_time_zone
from src.ufc_predictor.bout_rules import bout_discipline
from src.ufc_predictor.config import RAW_DATA_DIR


@dataclass(frozen=True)
class Org:
    id: str
    name: str
    short_name: str
    tagline: str
    sources: tuple[str, ...]
    root: Path | None = None  # where the CSV files are, when not data/raw/<id> (tests)

    @property
    def data_dir(self) -> Path:
        return self.root or RAW_DATA_DIR / self.id


ORGS: dict[str, Org] = {
    "pfl": Org(
        id="pfl",
        name="Professional Fighters League",
        short_name="PFL",
        tagline="PFL fighters, event results and rankings.",
        sources=("pflmma.com",),
    ),
    "bellator": Org(
        id="bellator",
        name="Bellator MMA",
        short_name="Bellator",
        tagline="The Bellator archive: every event from 2009 to 2023, its fighters and its champions.",
        sources=("espn.com", "wikipedia.org"),
    ),
    "one": Org(
        id="one",
        name="ONE Championship",
        short_name="ONE",
        tagline="ONE Championship fighters, event results, upcoming cards, world champions and rankings.",
        sources=("onefc.com", "wikipedia.org"),
    ),
    # The four organisations below are read from ESPN's public API (scripts/scrape_espn_org.py). ESPN has no belts or
    # rankings for them, so they have no champions page and their title bouts are not flagged. ESPN has only part of the bouts of
    # most RIZIN, KSW and LFA cards, and stops at the end of 2024 for RIZIN and KSW: what it lacks is added from Sherdog
    # (scripts/scrape_sherdog_org.py ksw|rizin|lfa), which does flag title bouts.
    "rizin": Org(
        id="rizin",
        name="RIZIN Fighting Federation",
        short_name="RIZIN",
        tagline="RIZIN fighters and event results.",
        sources=("espn.com", "sherdog.com"),
    ),
    "ksw": Org(
        id="ksw",
        name="Konfrontacja Sztuk Walki",
        short_name="KSW",
        tagline="KSW fighters and event results.",
        sources=("espn.com", "sherdog.com"),
    ),
    "lfa": Org(
        id="lfa",
        name="Legacy Fighting Alliance",
        short_name="LFA",
        tagline="LFA fighters and event results.",
        sources=("espn.com", "sherdog.com"),
    ),
    "cage-warriors": Org(
        id="cage-warriors",
        name="Cage Warriors",
        short_name="Cage Warriors",
        tagline="Cage Warriors fighters and event results.",
        sources=("espn.com",),
    ),
    # Read from the organisation's own site (scripts/scrape_oktagon.py): results, title bouts and upcoming cards, no rankings.
    "oktagon": Org(
        id="oktagon",
        name="OKTAGON MMA",
        short_name="OKTAGON",
        tagline="OKTAGON MMA fighters, event results and upcoming cards.",
        sources=("oktagonmma.com",),
    ),
    # Read from Sherdog's event pages (scripts/scrape_sherdog_org.py): full cards with results and title bouts, no rankings.
    "jungle-fight": Org(
        id="jungle-fight",
        name="Jungle Fight",
        short_name="Jungle Fight",
        tagline="Jungle Fight fighters and event results.",
        sources=("sherdog.com",),
    ),
    "invicta": Org(
        id="invicta",
        name="Invicta Fighting Championships",
        short_name="Invicta FC",
        tagline="Invicta FC fighters and event results.",
        sources=("sherdog.com",),
    ),
}

# Lightest to heaviest, men's divisions first, then women's. Anything unknown goes last in the order it was scraped.
DIVISION_ORDER = [
    "Flyweight", "Bantamweight", "Featherweight", "Lightweight", "Welterweight", "Middleweight", "Super Middleweight",
    "Light Heavyweight", "Cruiserweight", "Heavyweight", "Women's Atomweight", "Women's Strawweight", "Women's Flyweight",
    "Women's Bantamweight", "Women's Featherweight", "Women's Lightweight",
]

_cache: dict[str, dict] = {}
_build_lock = threading.RLock()
_ufc_career_stats: dict[str, dict] | None = None


def _get_ufc_career_stats() -> dict[str, dict]:
    global _ufc_career_stats
    if _ufc_career_stats is not None:
        return _ufc_career_stats
    stats_path = RAW_DATA_DIR / "fighter_career_stats.csv"
    fighters_path = RAW_DATA_DIR / "fighters.csv"
    res: dict[str, dict] = {}
    if stats_path.exists() and fighters_path.exists():
        with stats_path.open(encoding="utf-8-sig") as h:
            by_url = {row["fighter_url"]: row for row in csv.DictReader(h)}
        with fighters_path.open(encoding="utf-8-sig") as h:
            for row in csv.DictReader(h):
                name = f"{row.get('first_name', '')} {row.get('last_name', '')}".strip()
                st = by_url.get(row.get("fighter_url", ""))
                if st:
                    res[_name_key(name)] = st
    _ufc_career_stats = res
    return _ufc_career_stats


def get_org(org_id: str) -> Org:
    try:
        return ORGS[org_id.lower()]
    except KeyError as exc:
        raise KeyError(f"Unknown organisation: {org_id}") from exc


def list_orgs() -> list[Org]:
    return list(ORGS.values())


# --------------------------------------------------------------------------- loading


def _name_key(value: str | None) -> str:
    text = unicodedata.normalize("NFKD", value or "").encode("ascii", "ignore").decode("ascii").lower()
    return " ".join(re.sub(r"[^a-z0-9]+", " ", text).split())


def _read_rows(path: Path) -> list[dict]:
    if not path.exists():
        return []
    with path.open(encoding="utf-8-sig", newline="") as handle:
        return list(csv.DictReader(handle))


@cache
def _shared_portraits() -> dict[str, str]:
    """Reuse bundled portraits only for the exact ESPN headshot URL."""
    photos = {}
    for org in ("bellator", "cage-warriors", "ksw", "lfa", "rizin", "pfl"):
        for row in _read_rows(RAW_DATA_DIR / org / "fighters.csv"):
            image = row.get("image_url") or ""
            if image.startswith("/fighter-photos/") and row.get("headshot_url"):
                photos[row["headshot_url"]] = image
    for row in _read_rows(RAW_DATA_DIR / "fighter_photos.csv"):
        if row.get("source_url") and (row.get("image_url") or "").startswith("/fighter-photos/"):
            photos[row["source_url"]] = row["image_url"]
    return photos


def _portrait(row: dict) -> str | None:
    local = _text(row.get("image_url"))
    if local:
        return local
    source = row.get("headshot_url") or ""
    match = re.fullmatch(r"https://a[.]espncdn[.]com/i/headshots/mma/players/full/([0-9]+)[.]png", source)
    if match and row.get("profile_url") == f"https://www.espn.com/mma/fighter/_/id/{match[1]}":
        return _shared_portraits().get(source)
    return None


def _text(value) -> str | None:
    text = str(value).strip() if value is not None else ""
    return text or None


def _number(value) -> float | None:
    try:
        return float(str(value).strip())
    except (TypeError, ValueError):
        return None


def _integer(value) -> int | None:
    number = _number(value)
    return None if number is None else int(number)


def _signature(org: Org) -> tuple:
    return (date.today(),) + tuple(
        (org.data_dir / name).stat().st_mtime_ns if (org.data_dir / name).exists() else None
        for name in ("fights.csv", "fighters.csv", "rankings.csv", "fighter_stats.csv")
    )


def _data(org_id: str) -> dict:
    """Everything the endpoints need for one organisation, rebuilt when one of its CSV files changes."""
    org = get_org(org_id)
    signature = _signature(org)
    cached = _cache.get(org.id)
    if cached is not None and cached["signature"] == signature:
        return cached
    # One build at a time: two visitors arriving after a start would otherwise each do the same seconds of work. A single lock,
    # which the same thread may take again, because building an organization can look into another.
    with _build_lock:
        cached = _cache.get(org.id)
        if cached is None or cached["signature"] != signature:
            cached = _cache[org.id] = {"signature": signature, **_build(org)}
        return cached


# --------------------------------------------------------------------------- building


def _format_fight(row: dict) -> dict:
    return {
        "fighter_1": row["fighter_1"],
        "fighter_2": row["fighter_2"],
        "winner": _text(row.get("winner")),
        "weight_class": _text(row.get("weight_class")),
        "stage": _text(row.get("stage")),
        "method": _text(row.get("method")),
        "method_detail": _text(row.get("method_detail")),
        "round": _integer(row.get("round")),
        "time": _text(row.get("time")),
        "fight_url": _text(row.get("fight_url")),
        "title_fight": True if str(row.get("title_fight", "")).lower() == "true" else None,
        # The sport of the bout, when the source says it (the ONE file does): "MMA", "Muay Thai", "Kickboxing"...
        "discipline": _text(bout_discipline(row)),
    }


def _build_events(fight_rows: list[dict]) -> list[dict]:
    by_event: dict[str, list[dict]] = {}
    for row in fight_rows:
        by_event.setdefault(row["event_slug"], []).append(row)

    events = []
    for slug, rows in by_event.items():
        rows.sort(key=lambda row: _integer(row.get("card_order")) or 0)
        first = rows[0]
        events.append(
            {
                "slug": slug,
                "name": first["event_name"],
                "date": _text(first.get("event_date")),
                "location": _text(first.get("location")),
                "venue_time_zone": venue_time_zone(_text(first.get("location"))),
                "circuit": _text(first.get("circuit")),
                "event_url": _text(first.get("event_url")),
                **({"starts_at": start} if (start := _text(first.get("starts_at"))) else {}),
                "fight_count": len(rows),
                "fights": [_format_fight(row) for row in rows],
            }
        )
    return events


def _fighter_history(events: list[dict]) -> dict[str, list[dict]]:
    """name key -> every bout of that fighter, newest first."""
    history: dict[str, list[dict]] = {}
    for event in events:
        for fight in event["fights"]:
            for name, opponent in ((fight["fighter_1"], fight["fighter_2"]), (fight["fighter_2"], fight["fighter_1"])):
                result = "win" if fight["winner"] == name else "loss" if fight["winner"] == opponent else None
                method = (fight["method"] or "").upper()
                outcome = result or ("no_contest" if method == "NO CONTEST" else "draw" if method == "DRAW" else None)
                history.setdefault(_name_key(name), []).append(
                    {
                        "event_name": event["name"],
                        "date": event["date"],
                        "opponent": opponent,
                        "result": result,
                        "weight_class": fight["weight_class"],
                        "method": fight["method"],
                        "method_detail": fight["method_detail"],
                        "round": fight["round"],
                        "time": fight["time"],
                        "winner": fight["winner"],
                        "location": event["location"],
                        "fight_url": fight["fight_url"],
                        "title_fight": fight["title_fight"],
                        "discipline": fight["discipline"],
                        "outcome": outcome,
                    }
                )
    for fights in history.values():
        fights.sort(key=lambda fight: fight["date"] or "", reverse=True)
    return history


def _build_rankings(rows: list[dict], fighters_by_key: dict[str, dict], last_fight: dict[str, str]) -> list[dict]:
    categories: dict[str, dict] = {}
    for row in rows:
        entry_rank = _integer(row.get("rank")) or 0
        name = (row.get("fighter") or "").strip()
        category = categories.setdefault(
            row["category"], {"category": row["category"], "is_p4p": str(row.get("is_p4p", "")).lower() == "true", "entries": []}
        )
        if not name:  # a vacant title
            continue
        key = _name_key(name)
        fighter = fighters_by_key.get(key)
        category["entries"].append(
            {
                "rank": entry_rank,
                "fighter": name,
                "rank_change": _text(row.get("rank_change")),
                "status": _text(row.get("status")),
                "win_rate": fighter["win_rate"] if fighter else None,
                "last_fight": last_fight.get(key),
                "athlete_url": fighter["profile_url"] if fighter else None,
            }
        )
    for category in categories.values():
        category["entries"].sort(key=lambda entry: (entry["rank"], entry["status"] != "champion"))

    def order(category: dict) -> tuple:
        label = category["category"]
        if label in DIVISION_ORDER:
            return (not category["is_p4p"], DIVISION_ORDER.index(label), label)
        return (not category["is_p4p"], len(DIVISION_ORDER), label)

    return sorted(categories.values(), key=order)


def _record_from_fights(fights: list[dict], today: str) -> str | None:
    """'W-L-D' of the bouts already fought, or None when there are none."""
    fought = [fight for fight in fights if fight["outcome"] and (fight["date"] or "") <= today]
    if not fought:
        return None
    wins = sum(fight["outcome"] == "win" for fight in fought)
    losses = sum(fight["outcome"] == "loss" for fight in fought)
    return f"{wins}-{losses}-{sum(fight['outcome'] == 'draw' for fight in fought)}"


def _build_fighters(
    rows: list[dict],
    history: dict[str, list[dict]],
    rankings: list[dict],
    upcoming: dict[str, dict],
    today: str,
    season_stats: dict[str, list[dict]] | None = None,
    *, org_id: str | None = None,
) -> list[dict]:
    """One entry per person: when a person has two profile pages, the one with the latest fight wins."""
    chosen: dict[str, dict] = {}
    for row in rows:
        key = _name_key(row.get("name"))
        current = chosen.get(key)
        if current is None or (row.get("last_fight_date") or "") > (current.get("last_fight_date") or ""):
            chosen[key] = row

    # A division place or title tells more than a pound-for-pound place, which is only used when there is nothing else.
    titles: dict[str, str] = {}
    positions: dict[str, str] = {}
    for category in sorted(rankings, key=lambda item: item["is_p4p"]):
        for entry in category["entries"]:
            key = _name_key(entry["fighter"])
            if entry["rank"] == 0 and not category["is_p4p"]:
                titles[key] = entry["status"] or "champion"
                positions.setdefault(key, f"{'Interim ' if entry['status'] == 'interim' else ''}Champion · {category['category']}")
            elif entry["rank"] > 0:
                positions.setdefault(key, f"#{entry['rank']} {category['category'].replace('Pound-for-Pound', 'P4P')}")

    from backend.app.services.crossorg_service import catalog_matcher  # imported here: crossorg_service imports this module

    ufc_stats = _get_ufc_career_stats()
    match_catalog = catalog_matcher() if ufc_stats else (lambda name, division, profile_url: None)

    fighters = []
    for key, row in chosen.items():
        wins, losses, draws = _integer(row.get("wins")), _integer(row.get("losses")), _integer(row.get("draws"))
        no_contests = _integer(row.get("no_contests"))
        fights = history.get(key, [])
        # Mixed OKTAGON and LFA cards include exhibitions and other rulesets.
        # Keep them on the timeline, outside pro MMA statistics.
        statistical_fights = [f for f in fights if not f.get("discipline") or is_mma(f.get("discipline"))] if org_id in {"oktagon", "lfa"} else fights
        decided = (wins or 0) + (losses or 0) + (draws or 0)
        # Without a record of its own in the CSV, the organization's record is counted from the bouts we have.
        org_record = _text(row.get("org_record")) or _record_from_fights(statistical_fights, today)
        division = _text(row.get("weight_class")) or next((fight["weight_class"] for fight in fights if fight["weight_class"]), None)

        # Performance & combat stats from fight history
        completed_bouts = [f for f in statistical_fights if f["date"] and f["date"] <= today and (f["winner"] or f["outcome"])]
        completed_wins = [f for f in completed_bouts if f["winner"] == row["name"] or f["outcome"] == "win"]
        ko_wins = sum(1 for f in completed_wins if (f.get("method") or "").upper() in ("KO/TKO", "KO", "TKO"))
        sub_wins = sum(1 for f in completed_wins if (f.get("method") or "").upper() in ("SUB", "SUBMISSION"))
        total_wins_cnt = max(1, len(completed_wins) if completed_wins else (wins or 1))

        finish_rate = round((ko_wins + sub_wins) / total_wins_cnt, 2) if completed_wins else None
        ko_rate = round(ko_wins / total_wins_cnt, 2) if completed_wins else None
        sub_rate = round(sub_wins / total_wins_cnt, 2) if completed_wins else None

        # Calculate current win streak (most recent completed fights)
        win_streak = 0
        for f in completed_bouts:
            if f["winner"] == row["name"] or f["outcome"] == "win":
                win_streak += 1
            else:
                break

        # Striking & grappling stats: only a fighter who also has UFC career stats has any, and only when the name passes
        # the same guards as the link to the UFC profile (a namesake in another division, or on another Sherdog page, is another person).
        catalog_name = match_catalog(row["name"], division, row.get("profile_url"))
        ufc_stat = ufc_stats.get(_name_key(catalog_name)) if catalog_name else None

        if ufc_stat:
            try:
                sig_str_acc = round(float(str(ufc_stat.get("sig_str_acc", "")).replace("%", "")) / 100, 2) if ufc_stat.get("sig_str_acc") else None
            except (ValueError, TypeError):
                sig_str_acc = None
            try:
                slpm = float(ufc_stat.get("slpm", 0)) if ufc_stat.get("slpm") else None
            except (ValueError, TypeError):
                slpm = None
            try:
                sapm = float(ufc_stat.get("sapm", 0)) if ufc_stat.get("sapm") else None
            except (ValueError, TypeError):
                sapm = None
            try:
                str_def = round(float(str(ufc_stat.get("str_def", "")).replace("%", "")) / 100, 2) if ufc_stat.get("str_def") else None
            except (ValueError, TypeError):
                str_def = None
            try:
                td_avg = float(ufc_stat.get("td_avg", 0)) if ufc_stat.get("td_avg") else None
            except (ValueError, TypeError):
                td_avg = None
            try:
                td_acc = round(float(str(ufc_stat.get("takedown_acc", "")).replace("%", "")) / 100, 2) if ufc_stat.get("takedown_acc") else None
            except (ValueError, TypeError):
                td_acc = None
            try:
                td_def = round(float(str(ufc_stat.get("td_def", "")).replace("%", "")) / 100, 2) if ufc_stat.get("td_def") else None
            except (ValueError, TypeError):
                td_def = None
            try:
                sub_avg = float(ufc_stat.get("sub_avg", 0)) if ufc_stat.get("sub_avg") else None
            except (ValueError, TypeError):
                sub_avg = None
        else:
            # No measured numbers outside the UFC: these stay empty. They used to be estimated here from the win rate and the
            # finish rates and shown as if measured, which also made the model read the record a second time.
            sig_str_acc = None
            slpm = None
            sapm = None
            str_def = None
            td_avg = None
            td_acc = None
            td_def = None
            sub_avg = None

        fighters.append(
            {
                "name": row["name"],
                "nickname": _text(row.get("nickname")),
                "is_active": row.get("status") == "active",
                "age": _number(row.get("age")),
                "height_cm": _number(row.get("height_cm")),
                "weight_lbs": _number(row.get("weight_lbs")),
                "reach_cm": _number(row.get("reach_cm")),
                "leg_reach_cm": _number(row.get("leg_reach_cm")),
                "wins": wins,
                "losses": losses,
                "draws": draws,
                "no_contests": no_contests,
                "total_fights": decided + (no_contests or 0) if wins is not None else None,
                "win_rate": round(wins / decided, 4) if wins is not None and decided else None,
                "division": division,
                "belt": titles.get(key) in ("champion", "interim"),
                "title_status": titles.get(key),
                "ranking": positions.get(key),
                "image_url": _portrait(row),
                "profile_url": _text(row.get("profile_url")),
                "hometown": _text(row.get("hometown")),
                "country": _text(row.get("country")),
                "country_code": _text(row.get("country_code")),
                "camp": _text(row.get("camp")),
                "fighting_out_of": _text(row.get("fighting_out_of")),
                "circuit": _text(row.get("circuit")),
                "org_record": org_record,
                "org_fights": len(fights),
                "first_fight_date": _text(row.get("first_fight_date")),
                "last_fight_date": _text(row.get("last_fight_date")),
                "next_fight": upcoming.get(key),
                "sig_str_acc": sig_str_acc,
                "sig_strikes_landed_per_min": slpm,
                "sig_strikes_absorbed_per_min": sapm,
                "striking_defense": str_def,
                "takedown_avg_per_15min": td_avg,
                "takedown_acc": td_acc,
                "takedown_defense": td_def,
                "submission_avg_per_15min": sub_avg,
                "finish_rate": finish_rate,
                "ko_rate": ko_rate,
                "sub_rate": sub_rate,
                "win_streak": win_streak,
                "season_stats": (season_stats or {}).get(row.get("slug") or "", []),
            }
        )
    fighters.sort(key=lambda fighter: (not fighter["is_active"], _name_key(fighter["name"])))
    return fighters


SEASON_STAT_FIELDS = (
    "max_punch_speed_mph", "strikes", "arm_strikes", "leg_strikes", "ground_strikes", "takedowns", "inner_zone_pct", "outer_zone_pct",
)


def _season_stats(org: Org) -> dict[str, list[dict]]:
    """slug -> the seasons an organization prints stats for (fighter_stats.csv), newest first. A row with an empty season only
    records that the fighter's page was read and prints none."""
    seasons: dict[str, list[dict]] = {}
    for row in _read_rows(org.data_dir / "fighter_stats.csv"):
        season = _integer(row.get("season"))
        if season is None:
            continue
        seasons.setdefault(row["slug"], []).append(
            {"season": season, **{field: _text(row.get(field)) for field in SEASON_STAT_FIELDS}}
        )
    for rows in seasons.values():
        rows.sort(key=lambda item: item["season"], reverse=True)
    return seasons


def _in_results(event: dict, today: str) -> bool:
    day = event["date"] or ""
    return day < today or (
        day == today and any(fight["winner"] or fight["method"] for fight in event["fights"])
    )


_event_cache: dict[str, tuple[tuple, dict]] = {}


def _event_lists(org: Org) -> dict:
    """Build the fight schedule without loading fighter profiles or rankings."""
    with _build_lock:
        stamp = (org.data_dir, *_signature(org)[:2])
        cached = _event_cache.get(org.id)
        if cached is None or cached[0] != stamp:
            cached = _event_cache[org.id] = (stamp, _schedule(org))
        return cached[1]


def _schedule(org: Org) -> dict:
    fight_rows = _read_rows(org.data_dir / "fights.csv")
    events = _build_events(fight_rows)
    today = date.today().isoformat()

    past = sorted((event for event in events if _in_results(event, today)), key=lambda event: event["date"] or "", reverse=True)
    upcoming = sorted((event for event in events if not _in_results(event, today)), key=lambda event: event["date"] or "9999")

    return {"all": events, "events": past, "upcoming": upcoming}


def _build(org: Org) -> dict:
    schedule = _event_lists(org)
    past, upcoming = schedule["events"], schedule["upcoming"]
    today = date.today().isoformat()
    history = _fighter_history(schedule["all"])
    # A fighter's last fight is the last one that happened, not the one booked for next month.
    last_fight = {}
    for key, fights in history.items():
        fought = [fight["date"] for fight in fights if fight["date"] and fight["date"] <= today and fight["outcome"]]
        if fought:
            last_fight[key] = fought[0]

    next_fight: dict[str, dict] = {}
    for event in upcoming:
        for fight in event["fights"]:
            if fight["winner"] or fight["method"]:  # already fought (a card in progress today)
                continue
            for name, opponent in ((fight["fighter_1"], fight["fighter_2"]), (fight["fighter_2"], fight["fighter_1"])):
                next_fight.setdefault(_name_key(name), {"event": event["name"], "date": event["date"], "opponent": opponent})

    ranking_rows = _read_rows(org.data_dir / "rankings.csv")
    fighter_rows = _read_rows(org.data_dir / "fighters.csv")

    # Rankings need the win rates, the fighters need the titles: build the fighters twice, the first time without titles.
    season_stats = _season_stats(org)
    provisional = _build_fighters(fighter_rows, history, [], next_fight, today, season_stats, org_id=org.id)
    provisional_by_key = {_name_key(fighter["name"]): fighter for fighter in provisional}
    rankings = _build_rankings(ranking_rows, provisional_by_key, last_fight)
    fighters = _build_fighters(fighter_rows, history, rankings, next_fight, today, season_stats, org_id=org.id)

    checked = sorted(row.get("checked") or "" for row in fighter_rows)
    return {
        "events": past,
        "upcoming": upcoming,
        "history": history,
        "fighters": fighters,
        "rankings": rankings,
        "last_updated": checked[-1] if checked and checked[-1] else None,
        "fights_count": sum(event["fight_count"] for event in past),
    }


# --------------------------------------------------------------------------- public API


def get_org_counts(org_id: str) -> dict[str, int]:
    """How many fighters, events and fights an organization has, without building the profiles of every fighter."""
    org = get_org(org_id)
    cached = _cache.get(org.id)
    if cached and cached["signature"] == _signature(org):
        return {"fighters": len(cached["fighters"]), "events": len(cached["events"]), "fights": cached["fights_count"]}
    today = date.today().isoformat()
    past = [event for event in _build_events(_read_rows(org.data_dir / "fights.csv")) if _in_results(event, today)]
    return {
        # A person with two profile pages is one fighter, as in the list (see _build_fighters).
        "fighters": len({_name_key(row.get("name")) for row in _read_rows(org.data_dir / "fighters.csv")}),
        "events": len(past),
        "fights": sum(event["fight_count"] for event in past),
    }


def get_org_fighters(org_id: str) -> list[dict]:
    return _data(org_id)["fighters"]


def get_org_events(org_id: str) -> list[dict]:
    """Past events, newest first."""
    return _event_lists(get_org(org_id))["events"]


def get_org_upcoming_events(org_id: str) -> list[dict]:
    """Today's and future events, soonest first."""
    return _event_lists(get_org(org_id))["upcoming"]


def get_org_rankings(org_id: str) -> list[dict]:
    return _data(org_id)["rankings"]


def get_org_fighter_fights(org_id: str, name: str) -> list[dict]:
    """Every bout of one fighter, newest first (upcoming ones included). Raises KeyError for an unknown name."""
    data = _data(org_id)
    key = _name_key(name)
    if not any(_name_key(fighter["name"]) == key for fighter in data["fighters"]):
        raise KeyError(f"Fighter not found: {name}")
    return data["history"].get(key, [])


def get_org_data_info(org_id: str) -> dict:
    org = get_org(org_id)
    data = _data(org_id)
    return {
        "last_updated": data["last_updated"],
        "fighters_count": len(data["fighters"]),
        "events_count": len(data["events"]),
        "fights_count": data["fights_count"],
        "sources": list(org.sources),
    }


def is_mma(discipline: str | None) -> bool:
    """True only for a bout whose source says it is MMA. A bout of another sport, and one whose source does not say its
    sport, are not: the prediction model is trained on MMA fights, so it is not shown for a bout that may be something else."""
    return (discipline or "").strip().upper() == "MMA"


# Organizations that only hold MMA bouts, so their files have no sport column to say so.
MMA_ONLY_ORGS = frozenset({"pfl"})


def get_org_upcoming_predictions(org_id: str, service: Any) -> list[dict[str, Any]]:
    """Calculate upcoming matchup predictions for an organization using the predictive model.

    The model is trained on MMA fights only, so a bout gets a prediction only when its source says it is MMA: not one of another
    sport, and not one whose sport is not named (unless the organization holds nothing but MMA, see MMA_ONLY_ORGS)."""
    if service is None:
        return []
    from backend.app.services.prediction_service import is_tie  # imported here: prediction_service reads the profiles of this module

    events = get_org_upcoming_events(org_id)
    mma_only = org_id.lower() in MMA_ONLY_ORGS
    picks: list[dict[str, Any]] = []
    for event in events:
        for fight in event.get("fights", []):
            fighter_1 = fight.get("fighter_1")
            fighter_2 = fight.get("fighter_2")
            if not fighter_1 or not fighter_2:
                continue
            discipline = fight.get("discipline")
            if not (is_mma(discipline) or (mma_only and not discipline)):
                continue
            try:
                result = service.predict_pick(fighter_1, fighter_2)
            except Exception:
                continue
            # Exactly 50%: the model has nothing that tells the two apart (no age, height or reach on file), so there is no pick.
            if is_tie(result["fighter_a_probability"]):
                continue
            picks.append(
                {
                    "event_name": event.get("name", ""),
                    "event_date": event.get("date"),
                    "fighter_1": fighter_1,
                    "fighter_2": fighter_2,
                    "predicted_winner": result["predicted_winner"],
                    "probability": result["probability"],
                    "fighter_1_probability": result["fighter_a_probability"],
                    "title_fight": fight.get("title_fight"),
                    "bmf_title": bool(fight.get("bmf_title")),
                    "interim_title": bool(fight.get("interim_title")),
                }
            )
    return picks
