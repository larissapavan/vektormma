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
                    [d, org, winner, loser, gyms.get(losing_team if w == slug else w, "")]
                )
    return dict(wins=wins, losses=losses, meetings=sorted(meetings, reverse=True))
