"""Sanity-check data/raw/*.csv after a refresh, before it is committed.

Compares each CSV in the working tree with the version in git HEAD and fails when a refresh looks broken
(for example ESPN or ufc.com changed format and the scraper wrote nothing or lost columns).

    python -m scripts.validate_data
"""

from __future__ import annotations

import csv
import io
import os
import re
import subprocess
import sys
import unicodedata
from collections import Counter
from datetime import date, datetime, timedelta
from pathlib import Path

from PIL import Image

from scripts.published_bouts import missing_results

RAW_DIR = Path("data") / "raw"
MAX_ROW_LOSS = 0.02  # tolerated shrink per file
# A finished card leaves upcoming_events.csv and is appended to event_cards.csv, so that file can shrink by one card.
ROW_LOSS = {"upcoming_events.csv": 0.40}
# Files the refresh rewrites; the others are maintained by hand or by other pipelines.
CHECKED = ["events.csv", "fights.csv", "event_cards.csv", "fighters.csv", "rankings.csv", "upcoming_events.csv", "fight_stats.csv", "gyms.csv", "gym_fighters.csv"]
# fight_stats.csv has two rows (one per fighter) for every fight ESPN has numbers for, about 17,000 in all.
MIN_ROWS = {"rankings.csv": 100, "fights.csv": 8000, "fighters.csv": 4000, "events.csv": 700, "fight_stats.csv": 10000, "gyms.csv": 800, "gym_fighters.csv": 1400}
MAX_CONTRADICTORY_SHARE = 0.005  # share of fight_stats.csv rows that may have more landed than attempted (it is 0.11% today)
MAX_RANK = 15  # the UFC ranks 15 fighters per division (rank 0 is the champion)
# Organisations other than the UFC keep their three files in data/raw/<org>/ (see scripts/scrape_pfl.py and scrape_one.py).
# RIZIN, KSW, LFA and Cage Warriors come from scripts/scrape_espn_org.py; ESPN has no rankings for them, so rankings.csv is only a header.
# OKTAGON comes from scripts/scrape_oktagon.py; Jungle Fight and Invicta FC from scripts/scrape_sherdog_org.py (no rankings either).
ORG_DIRS = ["pfl", "one", "bellator", "rizin", "ksw", "lfa", "cage-warriors", "oktagon", "jungle-fight", "invicta"]
ORG_FILES = ["fights.csv", "fighters.csv", "rankings.csv"]
ORG_MIN_ROWS = {
    "pfl": {"fights.csv": 1300, "fighters.csv": 900, "rankings.csv": 50},
    "one": {"fights.csv": 4500, "fighters.csv": 3500, "rankings.csv": 20},
    "bellator": {"fights.csv": 2500, "fighters.csv": 1500, "rankings.csv": 8},  # an archive: the numbers will not change
    "rizin": {"fights.csv": 520, "fighters.csv": 400, "rankings.csv": 0},
    "ksw": {"fights.csv": 700, "fighters.csv": 450, "rankings.csv": 0},
    "lfa": {"fights.csv": 1200, "fighters.csv": 1300, "rankings.csv": 0},
    "cage-warriors": {"fights.csv": 1000, "fighters.csv": 830, "rankings.csv": 0},
    "oktagon": {"fights.csv": 1100, "fighters.csv": 750, "rankings.csv": 0},
    "jungle-fight": {"fights.csv": 1500, "fighters.csv": 1600, "rankings.csv": 0},
    "invicta": {"fights.csv": 480, "fighters.csv": 360, "rankings.csv": 0},
}
# Approved additions in append order. Once a column is committed it stays part of the header.
ADDED_COLUMNS = {
    "upcoming_events.csv": ["starts_at"],
    "pfl/fights.csv": ["starts_at"],
    "one/fights.csv": ["discipline", "starts_at"],
}
PHOTO_DIR = Path("frontend") / "public" / "fighter-photos"
# A refresh once replaced the champion belt photos (50 to 170 KB) with 4 KB files: the source had served a tiny thumbnail. A photo
# that was big enough to matter and shrinks to under this share of its committed size is a bad download, not a new picture,
# unless it has more pixels than a thumbnail: ufc.com's originals are 13 KB at 520 px, the thumbnails 4 KB at 208 px.
PHOTO_MIN_COMMITTED_BYTES = 20_000
PHOTO_MAX_SHRINK = 0.30
PHOTO_THUMBNAIL_SIDE = 300
MAX_ANNOTATIONS = 9  # GitHub shows at most ten error annotations per step
STALE_UPCOMING_DAYS = 3  # a card this far past its date should have turned into results by now


def read_rows(text: str) -> list[list[str]]:
    return list(csv.reader(io.StringIO(text)))


def valid_header(path: str, previous: list[str], current: list[str]) -> bool:
    additions = [column for column in ADDED_COLUMNS.get(path, []) if column not in previous]
    return len(current) >= len(previous) and current == (previous + additions)[:len(current)]


def committed_text(path: Path) -> str | None:
    result = subprocess.run(["git", "show", f"HEAD:{path.as_posix()}"], capture_output=True, text=True, encoding="utf-8")
    return result.stdout if result.returncode == 0 else None


def published_results_problems(label: str, previous: str, current: str) -> list[str]:
    old = list(csv.DictReader(io.StringIO(previous)))
    new = list(csv.DictReader(io.StringIO(current)))
    lost = missing_results(old, new)
    if lost and label == "lfa/fights.csv":
        # LFA 57, 65, 80 and 153 had two sources for the same completed fight.
        # Require both original spellings and a surviving matching result.
        def signature(row):
            def canonical(field):
                name = row.get(field)
                return "Chepe Mariscal" if name == "Jose Mariscal" else name

            pair = frozenset((canonical("fighter_1"), canonical("fighter_2")))
            return (pair, canonical("winner"), *(row.get(k) for k in (
                "event_slug", "event_date", "outcome", "method", "round", "time", "discipline"
            )))

        def espn_results(rows):
            return {signature(row) for row in rows if "Chepe Mariscal" in (row.get("fighter_1"), row.get("fighter_2"))
                    and row.get("winner") and row.get("round") and row.get("time")}

        retained = espn_results(old) & espn_results(new)
        reviewed_cards = {"lfa-401106833", "lfa-401125360", "lfa-401188573", "lfa-600028733"}
        lost = [row for row in lost if not (
            row.get("event_slug") in reviewed_cards and "Jose Mariscal" in (row.get("fighter_1"), row.get("fighter_2"))
            and signature(row) in retained
        )]
    if not lost:
        return []
    cards = ", ".join(dict.fromkeys(row["event_name"] for row in lost[:5]))
    return [f"{label}: {len(lost)} published results disappeared or became pending (e.g. {cards})"]


def validate() -> list[str]:
    problems: list[str] = []
    for name in CHECKED:
        path = RAW_DIR / name
        if not path.exists():
            problems.append(f"{name}: file is missing")
            continue
        new_text = path.read_text(encoding="utf-8")
        new_rows = read_rows(new_text)
        if len(new_rows) - 1 < MIN_ROWS.get(name, 1):
            problems.append(f"{name}: only {max(len(new_rows) - 1, 0)} rows (minimum {MIN_ROWS.get(name, 1)})")
        old_text = committed_text(path)
        if old_text is None:
            continue
        old_rows = read_rows(old_text)
        if old_rows and new_rows and not valid_header(name, old_rows[0], new_rows[0]):
            problems.append(f"{name}: header changed {old_rows[0]} -> {new_rows[0]}")
        old_n, new_n = len(old_rows) - 1, len(new_rows) - 1
        if old_n > 0 and new_n < old_n * (1 - ROW_LOSS.get(name, MAX_ROW_LOSS)):
            problems.append(f"{name}: rows dropped from {old_n} to {new_n}")
        if name in {"fights.csv", "event_cards.csv"}:
            problems.extend(published_results_problems(name, old_text, new_text))
    return problems + structure_problems() + org_problems()


def warnings() -> list[str]:
    return (
        [f"champion mismatch: {note}" for note in champion_mismatches()]
        + [f"no fighter profile: {name}" for name in unmatched_names()]
        + [f"stale card: {note}" for note in stale_upcoming()]
        + [f"cancelled fight took place after all, remove it from cancelled_fights.csv: {fight_id}" for fight_id in retired_cancelled_fights()]
        + org_warnings()
    )


def read_dicts(path: Path) -> list[dict[str, str]]:
    if not path.exists():
        return []
    with path.open(encoding="utf-8", newline="") as handle:
        return list(csv.DictReader(handle))


def name_key(value: str) -> str:
    ascii_text = unicodedata.normalize("NFKD", str(value or "")).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", ascii_text.lower())


def rankings_structure_problems() -> list[str]:
    """Rows that would break the Rankings page: a repeated fighter, a rank outside 0-15, a P4P list with a champion.

    Two fighters may share a rank: the UFC publishes ties (for example two at #6, then #8)."""
    problems: list[str] = []
    by_category: dict[str, list[dict[str, str]]] = {}
    for row in read_dicts(RAW_DIR / "rankings.csv"):
        by_category.setdefault(row["category"], []).append(row)
    for category, rows in by_category.items():
        ranks = [row["rank"].strip() for row in rows]
        if any(not rank.isdigit() or int(rank) > MAX_RANK for rank in ranks):
            problems.append(f"rankings.csv: {category} has a rank outside 0-{MAX_RANK}")
        for fighter, count in Counter(name_key(row["fighter"]) for row in rows).items():
            if count > 1:
                problems.append(f"rankings.csv: {category} lists the same fighter twice ({fighter})")
        if rows[0]["is_p4p"].strip().lower() == "true" and "0" in ranks:
            problems.append(f"rankings.csv: {category} is pound-for-pound but has a champion row")
    return problems


def upcoming_structure_problems() -> list[str]:
    """Cards that would show a nonsense bout: a fighter against themself or booked twice on the same card."""
    problems: list[str] = []
    booked: dict[str, Counter] = {}
    for row in read_dicts(RAW_DIR / "upcoming_events.csv"):
        event, one, two = row["event_name"].strip(), row["fighter_1"].strip(), row["fighter_2"].strip()
        if not (one or two):
            continue  # an event with no bouts announced yet
        if not event:
            problems.append("upcoming_events.csv: a bout has no event name")
        if not (one and two):
            problems.append(f"upcoming_events.csv: {event}: a bout is missing a fighter")
            continue
        if name_key(one) == name_key(two):
            problems.append(f"upcoming_events.csv: {event}: {one} is booked against themself")
        booked.setdefault(event, Counter()).update({name_key(one): 1, name_key(two): 1})
    for event, counts in booked.items():
        problems.extend(
            f"upcoming_events.csv: {event}: a fighter is booked more than once ({key})" for key, n in counts.items() if n > 1
        )
    return problems


def fighter_record_problems() -> list[str]:
    bad = []
    for row in read_dicts(RAW_DIR / "fighters.csv"):
        for column in ("wins", "losses", "draws"):
            value = row.get(column, "").strip()
            if value and not value.isdigit():
                bad.append(f"{row.get('first_name', '')} {row.get('last_name', '')}".strip())
                break
    return [f"fighters.csv: {len(bad)} fighters have a non-numeric record (first: {bad[0]})"] if bad else []


def photo_manifest_problems() -> list[str]:
    """A photo the manifest lists must exist on disk, or the site would show a broken image for that fighter."""
    missing = [
        row["name"]
        for row in read_dicts(RAW_DIR / "fighter_photos.csv")
        if row.get("local_path", "").strip() and not Path(row["local_path"]).exists()
    ]
    return [f"fighter_photos.csv: {len(missing)} listed photos are missing on disk (first: {missing[0]})"] if missing else []


def committed_photo_sizes(photo_dir: Path = PHOTO_DIR) -> dict[str, int]:
    """The size in bytes of every photo in git HEAD, by repository path (one git call for all of them)."""
    result = subprocess.run(["git", "ls-tree", "-r", "-l", "HEAD", "--", photo_dir.as_posix()], capture_output=True, text=True, encoding="utf-8")
    sizes: dict[str, int] = {}
    if result.returncode != 0:
        return sizes
    for line in result.stdout.splitlines():
        info, _, name = line.partition("	")
        parts = info.split()
        if len(parts) == 4 and parts[3].isdigit():
            sizes[name] = int(parts[3])
    return sizes


def is_thumbnail(path: Path) -> bool:
    """No side of the picture is long enough for a photo (or it cannot be read as an image at all)."""
    try:
        with Image.open(path) as image:
            return max(image.size) < PHOTO_THUMBNAIL_SIDE
    except OSError:
        return True


def photo_shrink_problems(photo_dir: Path = PHOTO_DIR, committed: dict[str, int] | None = None) -> list[str]:
    """A photo that got much smaller than the one in git HEAD was overwritten by a bad download (a thumbnail, a placeholder)."""
    sizes = committed_photo_sizes(photo_dir) if committed is None else committed
    shrunk = []
    for name, old in sizes.items():
        path = Path(name)
        if old >= PHOTO_MIN_COMMITTED_BYTES and path.exists() and path.stat().st_size < old * PHOTO_MAX_SHRINK and is_thumbnail(path):
            shrunk.append(f"{path.name} ({old // 1000} KB -> {path.stat().st_size // 1000} KB)")
    if not shrunk:
        return []
    return [f"fighter-photos: {len(shrunk)} photos shrank to under {int(PHOTO_MAX_SHRINK * 100)}% of the committed size (first: {shrunk[0]})"]


def fight_stats_problems() -> list[str]:
    """Per-fight statistics that would feed the model nonsense: a fight without both sides, more landed than attempted,
    a negative count, or a fight that is not in event_cards.csv."""
    rows = read_dicts(RAW_DIR / "fight_stats.csv")
    if not rows:
        return []
    known = {row["fight_url"] for row in read_dicts(RAW_DIR / "event_cards.csv")}
    sources: dict[str, str] = {}
    conflicts: set[str] = set()
    sides: dict[str, list[str]] = {}
    for row in rows:
        source = row.get("espn_competition_id")
        if source and sources.setdefault(source, row["fight_url"]) != row["fight_url"]:
            conflicts.add(source)
        sides.setdefault(row["fight_url"], []).append(name_key(row["fighter"]))
    problems = [f"fight_stats.csv: {url} has {len(who)} rows, not one per fighter" for url, who in sides.items() if len(who) != 2 or who[0] == who[1]]
    problems += [f"fight_stats.csv: {url} is not a fight in event_cards.csv" for url in sides if known and url not in known]
    problems += [f"fight_stats.csv: ESPN competition {key} assigned to multiple fights" for key in sorted(conflicts)]
    contradictory = 0
    for row in rows:
        try:
            numbers = {k: float(v or 0) for k, v in row.items() if k not in {"fight_url", "event_date", "fighter", "opponent", "espn_event_id", "espn_competition_id", "espn_athlete_id"}}
        except ValueError:
            problems.append(f"fight_stats.csv: {row['fight_url']} has a number that is not a number")
            continue
        if any(v < 0 for v in numbers.values()):
            problems.append(f"fight_stats.csv: {row['fight_url']} ({row['fighter']}) has a negative number")
        contradictory += numbers.get("sig_landed", 0) > numbers.get("sig_attempted", 0) or numbers.get("td_landed", 0) > numbers.get("td_attempted", 0)
    # ESPN has a handful of fights with strikes landed but none attempted (the training code skips them). More than that
    # means the numbers changed meaning.
    if contradictory > max(MAX_CONTRADICTORY_SHARE * len(rows), 1):
        problems.append(f"fight_stats.csv: {contradictory} of {len(rows)} rows have more landed than attempted (the source has a few; this is too many)")
    return problems[:20]  # enough to see what is wrong


def gym_problems() -> list[str]:
    """A gym roster row for a gym that is not in gyms.csv, or a gym with no name, would show up as a broken page."""
    gyms = read_dicts(RAW_DIR / "gyms.csv")
    if not gyms:
        return []
    slugs = {row["slug"] for row in gyms}
    problems = [f"gyms.csv: a gym has no name ({row['slug']})" for row in gyms if not row["name"].strip()]
    orphans = {row["gym_slug"] for row in read_dicts(RAW_DIR / "gym_fighters.csv") if row["gym_slug"] not in slugs}
    if orphans:
        problems.append(f"gym_fighters.csv: {len(orphans)} gyms are not in gyms.csv (first: {sorted(orphans)[0]})")
    return problems


PICK_FIELDS = ["event_date", "fighter_1", "fighter_2", "prob_fighter_1", "predicted_winner", "confidence", "logged_at", "model", "snapshot"]


def prediction_log_problems(today: date | None = None, committed: str | None = None) -> list[str]:
    """The track record promises that a pick is saved before its fight and never touched afterwards."""
    now = (today or date.today()).isoformat()
    rows = {row["fight_key"]: row for row in read_dicts(RAW_DIR / "prediction_log.csv")}
    late = [key for key, row in rows.items() if row["logged_at"] >= row["event_date"]]
    problems = [f"prediction_log.csv: {len(late)} picks were saved on the day of the fight or later (first: {late[0]})"] if late else []
    text = committed_text(RAW_DIR / "prediction_log.csv") if committed is None else committed
    for old in csv.DictReader(io.StringIO(text or "")):
        key, new = old["fight_key"], rows.get(old["fight_key"])
        if new is None:
            problems.append(f"prediction_log.csv: the saved pick {key} is gone")
        elif (old["correct"] in {"True", "False"} or old["event_date"] <= now) and any((old.get(f) or "") != (new.get(f) or "") for f in PICK_FIELDS):
            problems.append(f"prediction_log.csv: the saved pick {key} was changed after its fight")
    return problems[:20]


CANCELLED_REASONS = {"injury", "missed_weight", "travel_restrictions", "event_cancelled", "other"}


def cancelled_fight_problems(today: date | None = None) -> list[str]:
    """cancelled_fights.csv is written by hand: a repeated id, an unknown reason, a self-fight or a date in the future would
    show up as a wrong card on the cancelled-fights page."""
    today = today or date.today()
    problems: list[str] = []
    seen: set[str] = set()
    for row in read_dicts(RAW_DIR / "cancelled_fights.csv"):
        fight_id = row.get("fight_id", "").strip()
        if not fight_id or fight_id in seen:
            problems.append(f"cancelled_fights.csv: missing or repeated id ({fight_id!r})")
        seen.add(fight_id)
        if not row["fighter_1"].strip() or not row["fighter_2"].strip() or name_key(row["fighter_1"]) == name_key(row["fighter_2"]):
            problems.append(f"cancelled_fights.csv: {fight_id} needs two different fighters")
        if row["reason"] not in CANCELLED_REASONS:
            problems.append(f"cancelled_fights.csv: {fight_id} has an unknown reason ({row['reason']!r})")
        if row["title_fight"] not in {"true", "false"}:
            problems.append(f"cancelled_fights.csv: {fight_id} title_fight must be true or false")
        try:
            booked = date.fromisoformat(row["event_date"])
        except ValueError:
            problems.append(f"cancelled_fights.csv: {fight_id} has no valid event_date")
            continue
        if booked >= today:
            problems.append(f"cancelled_fights.csv: {fight_id} is booked for {booked}, a fight that has not happened yet is not a cancelled one")
    return problems


def retired_cancelled_fights() -> list[str]:
    """A 'cancelled' fight that took place after all (it was rebooked): the page already hides it, the row should go."""
    try:
        from backend.app.services.cancelled_fights_service import has_taken_place, load_cancelled_rows
    except Exception:  # the data check must not depend on the API's imports working
        return []
    return [row["fight_id"] for row in load_cancelled_rows() if has_taken_place(row["fighter_1"], row["fighter_2"], row["event_date"])]


def structure_problems() -> list[str]:
    return (
        rankings_structure_problems()
        + upcoming_structure_problems()
        + fighter_record_problems()
        + photo_manifest_problems()
        + photo_shrink_problems()
        + fight_stats_problems()
        + gym_problems()
        + cancelled_fight_problems()
        + prediction_log_problems()
    )


def org_problems() -> list[str]:
    """The files of every other organisation: present, same header and not shrunk since the last commit, plus bouts that
    would break its pages (a fighter against themself, a winner who is not in the bout, a photo that is not on disk)."""
    problems: list[str] = []
    for org in ORG_DIRS:
        folder = RAW_DIR / org
        for name in ORG_FILES:
            path = folder / name
            label = f"{org}/{name}"
            if not path.exists():
                problems.append(f"{label}: file is missing")
                continue
            new_text = path.read_text(encoding="utf-8")
            new_rows = read_rows(new_text)
            if len(new_rows) - 1 < ORG_MIN_ROWS[org][name]:
                problems.append(f"{label}: only {max(len(new_rows) - 1, 0)} rows (minimum {ORG_MIN_ROWS[org][name]})")
            old_text = committed_text(path)
            if old_text is None:
                continue
            old_rows = read_rows(old_text)
            if old_rows and new_rows and not valid_header(label, old_rows[0], new_rows[0]):
                problems.append(f"{label}: header changed {old_rows[0]} -> {new_rows[0]}")
            old_n, new_n = len(old_rows) - 1, len(new_rows) - 1
            if old_n > 0 and new_n < old_n * (1 - MAX_ROW_LOSS):
                problems.append(f"{label}: rows dropped from {old_n} to {new_n}")
            if name == "fights.csv":
                problems.extend(published_results_problems(label, old_text, new_text))

        problems.extend(org_fight_problems(org))
        problems.extend(org_event_problems(org))
        photos_missing = [
            row["name"]
            for row in read_dicts(folder / "fighters.csv")
            if row.get("image_url", "").strip() and not (Path("frontend") / "public" / row["image_url"].lstrip("/")).exists()
        ]
        if photos_missing:
            problems.append(f"{org}/fighters.csv: {len(photos_missing)} listed photos are missing on disk (first: {photos_missing[0]})")
    return problems


def org_event_problems(org: str) -> list[str]:
    """An event is shown by its slug: two days under one slug would be shown as a single card."""
    days: dict[str, set[str]] = {}
    for row in read_dicts(RAW_DIR / org / "fights.csv"):
        days.setdefault(row.get("event_slug", ""), set()).add(row.get("event_date", ""))
    return [f"{org}/fights.csv: the event {slug} has bouts on {' and '.join(sorted(found))}" for slug, found in sorted(days.items()) if len(found) > 1][:20]


def org_fight_problems(org: str) -> list[str]:
    problems: list[str] = []
    seen: set[str] = set()
    for row in read_dicts(RAW_DIR / org / "fights.csv"):
        label = f"{org}/fights.csv: {row.get('event_name', '?')}"
        one, two, winner = row["fighter_1"].strip(), row["fighter_2"].strip(), row["winner"].strip()
        if not (one and two):
            problems.append(f"{label}: a bout is missing a fighter")
        elif name_key(one) == name_key(two) and name_key(one) != "tbd":  # "TBD vs TBD" is a placeholder bout, not one person twice
            problems.append(f"{label}: {one} is booked against themself")
        if winner and name_key(winner) not in (name_key(one), name_key(two)):
            problems.append(f"{label}: the winner {winner} is not in the bout {one} vs {two}")
        try:
            date.fromisoformat(row["event_date"])
        except ValueError:
            problems.append(f"{label}: event_date {row['event_date']!r} is not an ISO date")
        if row["fight_url"] in seen:
            problems.append(f"{label}: the bout {row['fight_url']} is listed twice")
        seen.add(row["fight_url"])
    return problems[:20]  # enough to see what is wrong


def org_warnings() -> list[str]:
    """Fighters on a card without a profile page (the site links to some pages that do not exist): the pages still list them."""
    notes = []
    for org in ORG_DIRS:
        known = {name_key(row["name"]) for row in read_dicts(RAW_DIR / org / "fighters.csv")}
        if not known:
            continue
        missing = {
            fighter
            for row in read_dicts(RAW_DIR / org / "fights.csv")
            for fighter in (row["fighter_1"], row["fighter_2"])
            if name_key(fighter) not in known
        }
        if missing:
            notes.append(f"{org}: {len(missing)} fighters on cards have no profile (first: {sorted(missing)[0]})")
    return notes


def unmatched_names() -> list[str]:
    """Ranked fighters and upcoming-card fighters with no profile in fighters.csv (after name_aliases.csv). Warning only:
    the app still lists them, but their profile and prediction will not open."""
    known = {name_key(f"{row['first_name']} {row['last_name']}") for row in read_dicts(RAW_DIR / "fighters.csv")}
    if not known:
        return []
    aliases = {name_key(row["alias"]): name_key(row["canonical"]) for row in read_dicts(RAW_DIR / "name_aliases.csv")}
    wanted: dict[str, str] = {}
    for row in read_dicts(RAW_DIR / "rankings.csv"):
        wanted.setdefault(name_key(row["fighter"]), f"{row['fighter']} (ranked, {row['category']})")
    for row in read_dicts(RAW_DIR / "upcoming_events.csv"):
        for column in ("fighter_1", "fighter_2"):
            if row[column].strip():
                wanted.setdefault(name_key(row[column]), f"{row[column]} ({row['event_name']})")
    return [label for key, label in wanted.items() if key not in known and aliases.get(key) not in known]


def stale_upcoming(today: date | None = None) -> list[str]:
    """Upcoming cards whose date has passed: ESPN should have settled them into results by now."""
    cutoff = (today or date.today()) - timedelta(days=STALE_UPCOMING_DAYS)
    stale = set()
    for row in read_dicts(RAW_DIR / "upcoming_events.csv"):
        try:
            day = datetime.strptime(row["event_date"].strip(), "%B %d, %Y").date()
        except ValueError:
            continue
        if day < cutoff:
            stale.add(f"{row['event_name']} ({row['event_date']}) is still listed as upcoming")
    return sorted(stale)


def champion_mismatches() -> list[str]:
    """Divisions where the official rankings and our hand-kept title_reigns.csv name different champions.

    Title changes are entered by hand, so after a title fight the rankings (refreshed daily) are the first to know. This
    only warns: the rankings can also be the one that is behind, and a vacant belt has no champion on either side."""
    rankings_path, reigns_path = RAW_DIR / "rankings.csv", RAW_DIR / "title_reigns.csv"
    if not rankings_path.exists() or not reigns_path.exists():
        return []
    with rankings_path.open(encoding="utf-8", newline="") as handle:
        ranked = {
            row["category"]: row["fighter"]
            for row in csv.DictReader(handle)
            if row["is_p4p"].strip().lower() != "true" and row["rank"].strip() == "0"
        }
    with reigns_path.open(encoding="utf-8", newline="") as handle:
        held = {
            row["division"]: row["champion"]
            for row in csv.DictReader(handle)
            if row["is_current"].strip().lower() == "true" and row["title_type"] == "undisputed"
        }

    def same(a: str, b: str) -> bool:
        return "".join(ch for ch in a.lower() if ch.isalnum()) == "".join(ch for ch in b.lower() if ch.isalnum())

    notes = []
    for division in sorted(set(ranked) | set(held)):
        official, ours = ranked.get(division), held.get(division)
        if official and ours and same(official, ours):
            continue
        if official or ours:
            notes.append(f"{division}: rankings say {official or 'nobody'}, title_reigns.csv says {ours or 'nobody'}")
    return notes


def annotations(problems: list[str]) -> list[str]:
    """One `::error` line per problem, so that the run's page on GitHub says what is wrong without opening the log."""
    shown = problems if len(problems) <= MAX_ANNOTATIONS else [*problems[: MAX_ANNOTATIONS - 1], f"and {len(problems) - MAX_ANNOTATIONS + 1} more, in the log"]
    escaped = (problem.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A") for problem in shown)
    return [f"::error title=Invalid data::{problem}" for problem in escaped]


def main() -> int:
    problems = validate()
    for problem in problems:
        print(f"[invalid] {problem}")
    if os.environ.get("GITHUB_ACTIONS") == "true":
        for line in annotations(problems):
            print(line)
    for note in warnings():
        # "::warning::" shows up as an annotation on the GitHub Actions run; elsewhere it is just a line of text.
        print(f"::warning::{note}")
    if problems:
        return 1
    print("[ok] data/raw looks consistent")
    return 0


if __name__ == "__main__":
    sys.exit(main())
