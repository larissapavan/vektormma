"""Publish dated observations. A missing listing alone never establishes a release or cancellation."""

from hashlib import sha256
import csv
import json
import os
import unicodedata
from collections import Counter
from datetime import datetime, timezone, timedelta, date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw"
PUBLIC = ROOT / "frontend/public"
SOURCES = {
    "ufc": "espn",
    "pfl": "pfl",
    "one": "one",
    "bellator": None,
    "oktagon": "oktagon",
    "cage-warriors": "espn_orgs",
    **dict.fromkeys(["lfa", "ksw", "rizin", "invicta", "jungle-fight"], "sherdog_orgs"),
}


def rows(path):
    if not path.exists():
        return []
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def day(value):
    return (
        value
        if "," not in value
        else datetime.strptime(value, "%B %d, %Y").date().isoformat()
    )


def observe(history, key, value, today):
    series = history.setdefault(key, [])
    if not series or series[-1][1] != value:
        if series and series[-1][0] == today:
            series.pop()
        series.append([today, value])


def audit(fights, people, photos, issues=None):
    counts = Counter()

    def flag(kind, name):
        counts[kind] += 1
        if issues is not None:
            issues.setdefault(kind, set()).add(name)

    totals = Counter()
    last_dates = {}
    for fight in fights:
        pair = [fight["fighter_1"], fight["fighter_2"]]
        winner = fight["winner"]
        if winner and winner not in pair:
            flag("winner", " × ".join(pair))
            continue
        for name in pair:
            if fight.get("event_date"):
                last_dates[name] = max(
                    last_dates.get(name, ""), day(fight["event_date"])
                )
            if name not in people:
                flag("profile", name)
            if winner:
                totals[name, "wins" if winner == name else "losses"] += 1
    for name, person in people.items():
        latest = person.get("last_fight") or person.get("last_fight_date")
        if latest and latest < last_dates.get(name, ""):
            flag("stale", name)
        if person["status"] == "active" and name not in photos:
            flag("photo", name)
        if any(
            person[field].isdigit() and int(person[field]) < totals[name, field]
            for field in ("wins", "losses")
        ):
            flag("record", name)
    return counts


# Reviewed card revisions only. On 15 Dec the same title slot changed opponents
# (a3cef6d, https://www.onefc.com/events/one-friday-fights-183/#bout-0).
# Keep checking the replacement until a result is available, even on the live API.
REVISED_BOOKINGS = {
    "one|2026-12-18|Aliff Sor.Dechapan|Prajanchai PK Saenchai":
        "one|2026-12-18|Abdallah Ondash|Aliff Sor.Dechapan",
}


def check_bookings(expected, completed, cancelled, today):
    """Keep missing bouts for review, allowing for cards crossing midnight."""
    missing = []
    pending = {}
    for original, label in expected.items():
        identity = REVISED_BOOKINGS.get(original, original)
        org, when, a, b = identity.split("|", 3)
        if (org, when, a, b) in cancelled:
            continue
        age = (date.fromisoformat(today) - date.fromisoformat(when)).days
        if age > 30 or any(
            (org, (date.fromisoformat(when) + timedelta(days=n)).isoformat(), a, b)
            in completed
            for n in (-1, 0, 1)
        ):
            continue
        pending[identity] = label
        if age >= 2:
            if identity not in missing:
                missing.append(identity)
    return pending, missing


def profile_issues(profiles):
    index = {}
    conflicting = []
    for slug, person in profiles.items():
        for name in person["names"].values():
            key = "".join(
                c for c in unicodedata.normalize("NFKD", name.casefold()) if c.isalnum()
            )
            if key:
                index.setdefault(key, set()).add(slug)
        records = {}
        for r in person.get("records", []):
            if r.get("checked"):
                records.setdefault(r["checked"], set()).add(
                    tuple(r.get(k) for k in ("wins", "losses", "draws", "nc"))
                )
        if any(len(values) > 1 for values in records.values()):
            conflicting.append(slug)
    return {
        "possible_duplicates": [sorted(ids) for ids in index.values() if len(ids) > 1],
        "record_conflicts": conflicting,
    }


def roster_delta(before, current):
    """Compare stable Roster.watch profiles, never infer a departure from disappearance."""
    if not before:
        return []
    changes = []
    for link, (name, status) in sorted(current.items()):
        prior = before.get(link)
        if status not in ("active", "former") or (not prior and status == "former"):
            continue
        if not prior or prior[1] != status:
            changes.append([name, prior[1] if prior else None, status, link])
    return changes


def generate(today, photo_root=None):
    photo_root = photo_root or PUBLIC
    refresh = json.loads((RAW / "refresh_status.json").read_text())
    history_file = RAW / "ranking_observations.json"
    history = json.loads(history_file.read_text()) if history_file.exists() else {}
    feed, info, latest = [], {}, {}
    titles, sources = [], {}
    divisions = {r["category"] for r in rows(RAW / "rankings.csv") if r["is_p4p"].lower() == "false"}
    last_bout = {}

    output = PUBLIC / "mma-updates.json"
    old = json.loads(output.read_text()) if output.exists() else {}
    previous = old.get("seen", {})
    changes = []
    now = (
        datetime.now(timezone.utc)
        .isoformat(timespec="milliseconds")
        .replace("+00:00", "Z")
    )
    state_path = RAW / "mma_checks.json"
    state = json.loads(state_path.read_text()) if state_path.exists() else {}
    expected = state.get("expected", {})
    for d, o, k, p, label in old.get("feed", []):
        if k == "bout":
            expected["|".join([o, d, *sorted(p.split(" × "))])] = label
    completed = set()
    cancelled = set()
    roster = {}
    for f in rows(RAW / "one/cancelled_fights.csv"):
        cancelled.add(("one", f["event_date"], *sorted([f["fighter_1"], f["fighter_2"]])))
        feed.append([f["event_date"], "one", "cancelled", f"{f['fighter_1']} × {f['fighter_2']}", f["event_name"]])
    for f in rows(RAW / "cancelled_fights.csv"):
        cancelled.add(
            ("ufc", f["event_date"], *sorted([f["fighter_1"], f["fighter_2"]]))
        )
    from scripts.editorial import active
    from scripts.card_changes import compare, conflicts
    cards = {}
    for entry in active() if RAW == ROOT/"data/raw" else []:
        if entry["action"]=="cancelar":
            a,b=sorted([entry["athlete"],entry["opponent"]])
            cancelled.add((entry["org"],entry["day"],a,b))
            feed.append([entry["day"],entry["org"],"cancelled",a+" × "+b,entry["event"]])
            sources["|".join([entry["org"],entry["day"],"cancelled",a+" × "+b])]=entry["source"]
    seen_dates = {}
    from scripts.ranking_audit import inspect_table
    report = {"ranking_review": []}
    for org, source in SOURCES.items():
        ufc = org == "ufc"
        folder = RAW if ufc else RAW / org
        people = {
            p["name"]: p
            for p in rows(folder / ("roster_watch.csv" if ufc else "fighters.csv"))
        }
        photos = (
            {p["name"] for p in rows(folder / "fighter_photos.csv") if p["image_url"]}
            if ufc
            else {
                name
                for name, p in people.items()
                if p["image_url"] or p["headshot_url"]
            }
        )
        fights = rows(folder / ("event_cards.csv" if ufc else "fights.csv"))
        past = [f for f in fights if f["method"] or f["winner"]]
        completed.update(
            (org, day(f["event_date"]), *sorted([f["fighter_1"], f["fighter_2"]]))
            for f in past
            if f["event_date"]
        )
        roster[org] = {name: p["status"] for name, p in people.items() if p["status"]}
        if past:
            last = max(past, key=lambda f: day(f["event_date"]))
            latest[org] = [day(last["event_date"]), last["event_name"]]
        future = (
            rows(folder / "upcoming_events.csv")
            if ufc
            else fights + rows(folder / "announced_fights.csv")
        )
        issues = {}
        checks = audit(
            [f for f in past if f.get("discipline", "").lower() in ("", "mma")],
            people,
            photos,
            issues,
        )
        table = rows(folder / "rankings.csv")
        report["ranking_review"].extend(inspect_table(org, table, refresh.get("rankings" if ufc else source, {}), today))
        for r in table:
            if r["is_p4p"].lower() == "true":
                continue
            observe(
                history, "|".join([org, r["fighter"], r["category"]]), r["rank"], today
            )
            if r["rank"] == "0" and r["fighter"] not in people:
                checks["champion"] += 1
                issues.setdefault("champion", set()).add(r["fighter"])
        if ufc:
            belts = rows(RAW / "bmf_title_fights.csv")
            for belt in belts:
                for fight in past:
                    if (
                        fight["event_name"] == belt["event_name"]
                        and {fight["fighter_1"], fight["fighter_2"]}
                        == {belt["fighter_1"], belt["fighter_2"]}
                        and fight["winner"] != belt["winner"]
                    ):
                        checks["belt"] += 1
                        issues.setdefault("belt", set()).add(belt["event_name"])
            for p in people.values():
                if p["debut"] and p["debut"] <= today and p["status"] == "active":
                    feed.append([p["debut"], org, "debut", p["name"], "UFC"])
            for p in rows(RAW / "status_overrides.csv"):
                if p["status"] == "former":
                    kind = (
                        "retired"
                        if "retired" in p["note"]
                        else "released"
                        if "released" in p["note"]
                        else "former"
                    )
                    feed.append(["", org, kind, p["name"], "UFC"])
            for bout in sorted(past, key=lambda row: day(row["event_date"])):
                for fighter in (bout["fighter_1"], bout["fighter_2"]):
                    last_bout[fighter] = day(bout["event_date"]), bout.get("weight_class")
            future += rows(RAW / "manual_fights.csv")
        seen = set()
        for f in future:
            d = day(f["event_date"])
            a, b = f["fighter_1"], f["fighter_2"]
            key = (d, *sorted([a, b]))
            if (
                not d
                or key in seen
                or f.get("method")
                or f.get("winner")
                or not a
                or not b
            ):
                continue
            seen.add(key)
            identity = "|".join([org, d, *sorted([a, b])])
            if (org, *key) in cancelled:
                continue
            expected[identity] = f["event_name"]
            if d < today:
                continue
            seen_dates[identity] = previous.get(
                identity,
                datetime.now(timezone.utc)
                .isoformat(timespec="milliseconds")
                .replace("+00:00", "Z"),
            )
            cards[identity] = dict(event=f["event_name"],weight=f.get("weight_class",""),time=f.get("starts_at",""),segment=f.get("card_segment",""),order=f.get("card_order",""),source=f.get("event_url") or source or org)
            feed.append([d, org, "bout", f"{a} × {b}", f["event_name"]])
            if ufc:
                weight = f.get("weight_class")
                if f.get("title_fight", "").lower() in {"true", "1", "yes"}:
                    titles.append([d, a, b, weight, f["event_name"]])
                for fighter in (a, b):
                    if fighter not in last_bout:
                        continue
                    when, prior = last_bout[fighter]
                    if weight in divisions and prior in divisions and weight != prior:
                        feed.append([d, org, "division", fighter, f"{prior} → {weight}"])
                    if (date.fromisoformat(d) - date.fromisoformat(when)).days >= 365:
                        feed.append([d, org, "return", fighter, when])
        info[org] = (refresh.get(source, {}).get("last_success") or "")[:10]
        if checks:
            report[org] = {key: sorted(names) for key, names in issues.items()}
            print(org, dict(checks))
            if "GITHUB_ACTIONS" in os.environ:
                print(f"::warning::Review {org} data {dict(checks)}")
    for f in rows(RAW / "cancelled_fights.csv"):
        feed.append(
            [
                f["event_date"],
                "ufc",
                "cancelled",
                f"{f['fighter_1']} × {f['fighter_2']}",
                f["event_name"],
            ]
        )
        if f.get("source_url", "").startswith("https://"):
            sources["|".join(["ufc", f["event_date"], "cancelled", feed[-1][3]])] = f["source_url"]
    for f in rows(RAW / "confirmed_moves.csv"):
        if (
            f["org"] not in SOURCES
            or not f["source"]
            or f["kind"]
            not in {"signing", "transfer", "retired", "released", "replacement"}
        ):
            raise ValueError("Invalid or unsourced confirmed move")
        if f["source"].startswith("https://"):
            sources["|".join([f["org"], f["date"], f["kind"], f["name"]])] = f["source"]
        feed.append([f["date"], f["org"], f["kind"], f["name"], f["detail"]])
    for key, observations in history.items():
        if len(observations) < 2:
            continue
        d, rank = observations[-1]
        if d < (date.fromisoformat(today) - timedelta(days=30)).isoformat():
            continue
        org, name, division = key.split("|", 2)
        changes.append([d, org, "ranking", name, division])
    for d, o, k, p, _label in feed + changes:
        if k in {"cancelled", "replacement", "ranking"}:
            identity = "|".join([o, k, d, p])
            seen_dates[identity] = previous.get(
                identity, now if d >= today or state else d + "T00:00:00Z"
            )
    expected, missing = check_bookings(expected, completed, cancelled, today)
    new_entries,gaps=compare(old.get("cards",{}),cards,{"|".join(c) for c in cancelled},now)
    timeline=old.get("timeline",[])
    for entry in new_entries:
        if entry[4]=="added" and not old.get("cards"):
            entry[0]=previous.get("|".join([entry[1],entry[2],*entry[5].split(" × ")]),now)
        timeline.append(entry)
    report["unconfirmed_removals"]=gaps
    report["schedule_conflicts"]=conflicts(cards,rows(RAW/"roster_watch.csv"))
    profiles = json.loads((PUBLIC / "profiles.json").read_text())
    report.update(profile_issues(profiles))
    aliases = {r["alias"]: r["canonical"] for r in rows(RAW / "name_aliases.csv")}
    review = json.loads((ROOT / "frontend/src/shared/data/reviews.json").read_text())
    reviewed = []
    for slug in report["record_conflicts"]:
        person = profiles[slug]
        n = person["names"].get("ufc")
        latest_check = max((r.get("checked") or "" for r in person["records"]), default="")
        if n in review["records"] and max(latest_check, last_bout.get(n, ("",))[0]) <= review["day"]:
            reviewed.append(slug)
    report["editorial_reviews"] = reviewed
    report["record_conflicts"] = [s for s in report["record_conflicts"] if s not in reviewed]
    images = {}
    for photo in rows(RAW / "fighter_photos.csv"):
        path = photo.get("local_path")
        if path and (ROOT / path).is_file() and (ROOT / path).resolve().is_relative_to(photo_root.resolve()):
            images.setdefault(sha256((ROOT / path).read_bytes()).hexdigest(), set()).add(aliases.get(photo["name"], photo["name"]))
    report["shared_photos"] = [sorted(names) for names in images.values() if len(names) > 1]
    report["stale_sources"] = sorted(org for org, checked in info.items()
                                     if SOURCES[org] and (not checked or checked < (date.fromisoformat(today) - timedelta(days=7)).isoformat()))
    report["missing_results"] = missing
    snapshot = {
        row["profile"]: [row["name"], row["status"]]
        for row in rows(RAW / "roster_watch.csv") if row.get("profile")
    }
    previous_snapshot = state.get("roster_watch", {})
    report["roster_watch"] = roster_delta(previous_snapshot, snapshot)
    report["roster_changes"] = []
    for org, current in roster.items():
        before = state.get("roster", {}).get(org, {})
        if before and current:
            for name in sorted(before.keys() | current.keys()):
                if before.get(name) != current.get(name):
                    report["roster_changes"].append(
                        [org, name, before.get(name), current.get(name)]
                    )
        elif not current:
            roster[org] = before
    state_path.write_text(
        json.dumps(
            {"expected": expected, "roster": roster, "roster_watch": snapshot or previous_snapshot},
            ensure_ascii=False,
            sort_keys=True,
            indent=1,
        )
        + "\n"
    )
    for key in [
        "ranking_review",
        "unconfirmed_removals",
        "schedule_conflicts",
        "shared_photos",
        "stale_sources",
        "possible_duplicates",
        "record_conflicts",
        "missing_results",
        "roster_changes",
        "roster_watch",
    ]:
        if report[key]:
            print(f"::warning::Review {len(report[key])} {key} in mma-review.json")
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as log:
            print("### MMA data checks", file=log)
            for key in ("roster_watch", "missing_results", "record_conflicts", "possible_duplicates"):
                print(f"- {key}: {len(report[key])}", file=log)
            print("See the mma-review artifact for source references and individual cases.", file=log)
    if os.getenv("RUNNER_TEMP"):
        (Path(os.environ["RUNNER_TEMP"]) / "mma-review.json").write_text(
            json.dumps(report, ensure_ascii=False, indent=2)
        )
    history_file.write_text(
        json.dumps(history, ensure_ascii=False, sort_keys=True, indent=1) + "\n"
    )
    output.write_text(
        json.dumps(
            {
                "review": {
                    org: {
                        "failed": bool(refresh.get(source, {}).get("failing_since")),
                        "pending": sum(key.startswith(org + "|") for key in missing),
                    }
                    for org, source in SOURCES.items()
                },
                "reigns": {
                    r["champion"] + "|" + r["division"]: r["date_won"]
                    for r in rows(RAW / "title_reigns.csv")
                    if r["is_current"] == "True" and r["date_won"]
                },
                "cards": cards,
                "timeline": timeline[-3000:],
                "titles": sorted(titles),
                "sources": sources,
                "feed": feed,
                "changes": changes,
                "info": info,
                "history": history,
                "seen": seen_dates,
                "latest": latest,
            },
            ensure_ascii=False,
            sort_keys=True,
        )
    )


if __name__ == "__main__":
    generate(datetime.now(timezone.utc).date().isoformat())
    if os.getenv("GITHUB_ACTIONS"):
        from scripts.market_archive import collect
        collect()
