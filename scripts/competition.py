"""Retrospective comparisons. Restrict rank evidence to observations before the bout."""

import json
from collections import defaultdict
from functools import lru_cache
from datetime import date, timedelta
from scripts.explorer import RAW, ORGS, rows, bouts, age, ledger


@lru_cache(maxsize=2)
def careers(today):
    from scripts.explorer import explore

    return explore(today, career_only=True)


def context():
    aliases = {r["alias"]: r["canonical"] for r in rows("name_aliases")}
    titles = {
        r["fight_url"]
        for r in rows("fight_details")
        if r["title_fight"].lower() == "true"
    }
    birth = {aliases.get(r["name"], r["name"]): r["dob"] for r in rows("roster_watch")}
    ranks = json.loads((RAW / "ranking_observations.json").read_text())
    history = defaultdict(list)
    for d, r in sorted(bouts("ufc"), key=lambda x: x[0]):
        a, b = [aliases.get(r[k], r[k]) for k in ("fighter_1", "fighter_2")]
        if a == b:
            continue
        for n, opp in [(a, b), (b, a)]:
            observations = ranks.get(f"ufc|{opp}|{r['weight_class']}", [])
            previous = next(
                (
                    int(v)
                    for day, v in reversed(observations)
                    if day < d
                    and (date.fromisoformat(d) - date.fromisoformat(day)).days <= 30
                ),
                None,
            )
            history[n].append(
                dict(
                    day=d,
                    age=age(birth.get(n, ""), d),
                    win=aliases.get(r["winner"], r["winner"]) == n,
                    title=r["fight_url"] in titles,
                    rank=previous,
                )
            )
    return history


@lru_cache(maxsize=1)
def histories():
    return context()


def compare(a, b, today):
    scores = careers(today)
    result = []
    for n in (a, b):
        pairs = scores.get(n, [])
        history = histories().get(n, [])
        result.append(
            [{**r, "score": v} for r, (d, v) in zip(history, pairs) if d == r["day"]]
        )
    return result


@lru_cache(maxsize=1)
def members():
    teams = defaultdict(set)
    for r in rows("gym_fighters"):
        teams[r["fighter"].replace("✓", "").strip()].add(r["gym_slug"])
    return {k: next(iter(v)) for k, v in teams.items() if len(v) == 1}


def gym_form(slug, today):
    names = members()
    gyms = {r["slug"]: r["name"] for r in rows("gyms")}
    since = (date.fromisoformat(today) - timedelta(days=365)).isoformat()
    wins = losses = 0
    meetings = []
    for org in ORGS:
        for d, _, winner, loser, *_ in ledger(org):
            if d > today:
                continue
            w, losing_team = names.get(winner), names.get(loser)
            if slug not in (w, losing_team):
                continue
            if since <= d:
                wins += int(w == slug)
                losses += int(losing_team == slug)
            if w and losing_team and w != losing_team:
                meetings.append(
                    [
                        d,
                        org,
                        winner,
                        loser,
                        gyms.get(losing_team if w == slug else w, ""),
                    ]
                )
    return dict(wins=wins, losses=losses, meetings=sorted(meetings, reverse=True))


def forecast_scores(log, today):
    """Published, settled predictions only. No inference on backtest rows."""
    from math import log as ln

    versions = defaultdict(list)
    samples = []
    for r in sorted(log, key=lambda row: row["event_date"]):
        day = r["event_date"]
        if not (
            r["logged_at"] and r["logged_at"][:10] <= day <= today and r["resolved_at"]
        ):
            continue
        if r["correct"] not in ("True", "False") or not r["winner"]:
            continue
        p = float(r["confidence"])
        if not 0.5 <= p <= 1:
            continue
        y = int(r["correct"] == "True")
        loss = -ln(max(1e-15, p if y else 1 - p))
        versions[r["model"] or "—"].append((day, (p - y) ** 2, loss))
        samples.append(p)
    return {
        "versions": [
            [
                key,
                group[0][0],
                group[-1][0],
                len(group),
                round(sum(v[1] for v in group) / len(group), 4),
                round(sum(v[2] for v in group) / len(group), 4),
            ]
            for key, group in versions.items()
        ],
        "windows": [
            round(sum(group) / 30, 4) for group in (samples[-60:-30], samples[-30:])
        ]
        if len(samples) >= 60
        else [],
    }


@lru_cache(maxsize=2)
def intelligence(today):
    import re

    cutoff = (date.fromisoformat(today) - timedelta(days=365)).isoformat()
    changes, ranked, streaks = [], [], []
    groups = defaultdict(lambda: [0, 0])
    aliases = {r["alias"]: r["canonical"] for r in rows("name_aliases")}
    sizes = {}
    for row in rows("fighters"):
        full = (row["first_name"] + " " + row["last_name"]).strip()
        height = re.findall(r"\d+", row["height"])
        reach = row["reach"].strip('" ')
        sizes[aliases.get(full, full)] = (
            round((int(height[0]) * 12 + int(height[1])) * 2.54)
            if len(height) == 2
            else None,
            round(float(reach) * 2.54) if reach.replace(".", "", 1).isdigit() else None,
        )
    scores = careers(today)
    for name, career in histories().items():
        history = [r for r in career if r["day"] <= today]
        if not history:
            continue
        prior = [score for day, score in scores.get(name, []) if day < cutoff]
        recent = [
            score for day, score in scores.get(name, []) if cutoff <= day <= today
        ]
        if prior and len(recent) >= 2 and recent[-1] > prior[-1]:
            changes.append([name, recent[-1] - prior[-1], len(recent)])
        opponents = [
            r for r in history if r["rank"] is not None and 0 <= r["rank"] <= 15
        ]
        if opponents:
            ranked.append([name, sum(r["win"] for r in opponents), len(opponents)])
        run = 0
        for r in reversed(history):
            if not r["win"]:
                break
            run += 1
        if run and history[-1]["day"] >= cutoff:
            streaks.append([name, run, history[-1]["day"]])
        height, reach = sizes.get(name, (None, None))
        for r in history:
            for field, value, step in (
                ("age", r["age"], 5),
                ("height", height, 10),
                ("reach", reach, 10),
            ):
                if value is not None:
                    group = groups[field, value // step * step, step]
                    group[0] += int(r["win"])
                    group[1] += 1

    def leaders(items):
        return sorted(items, key=lambda item: (-item[1], item[0]))[:10]

    return dict(
        day=today,
        changes=leaders(changes),
        ranked=leaders(ranked),
        streaks=leaders(streaks),
        groups=[
            [key, start, start + step - 1, *counts]
            for (key, start, step), counts in sorted(groups.items())
            if counts[1] >= 30
        ],
        striking=striking(today),
        drift=age_shift(today),
        **forecast_scores(rows("prediction_log"), today),
    )


def striking(today):
    """Top significant strike accuracy per division, with minimum volume."""
    by_fight = {
        r["fight_url"]: r["weight_class"]
        for d, r in bouts("ufc")
        if r["fight_url"] and d <= today and r["weight_class"]
    }
    totals = defaultdict(lambda: [0, 0, set()])
    for r in rows("fight_stats"):
        division = by_fight.get(r["fight_url"])
        if (
            not division
            or not r["sig_attempted"].isdigit()
            or not r["sig_landed"].isdigit()
        ):
            continue
        made, attempts = int(r["sig_landed"]), int(r["sig_attempted"])
        bucket = totals[division, r["fighter"]]
        if attempts < made or r["fight_url"] in bucket[2]:
            continue
        bucket[0] += made
        bucket[1] += attempts
        bucket[2].add(r["fight_url"])
    leaders = defaultdict(list)
    for (division, name), (hit, total, fights) in totals.items():
        if total >= 300 and len(fights) >= 5:
            leaders[division].append([name, hit, total])
    return {
        d: sorted(v, key=lambda r: (-r[1] / r[2], -r[2], r[0]))[:10]
        for d, v in sorted(leaders.items())
    }


def age_shift(today):
    """Total variation distance between age histograms, last two 365-day periods."""
    end = date.fromisoformat(today)
    bins = [[0] * 5, [0] * 5]
    for history in histories().values():
        for bout in history:
            days = (end - date.fromisoformat(bout["day"])).days
            if 0 <= days < 730 and bout["age"] is not None:
                bins[int(days < 365)][min(4, max(0, bout["age"] // 5 - 4))] += 1
    a, b = map(sum, bins)
    if min(a, b) < 100:
        return []
    return [a, b, round(sum(abs(x / a - y / b) for x, y in zip(*bins)) / 2, 4)]
