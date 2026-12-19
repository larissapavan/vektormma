"""Reproducible, retrospective MMA statistics. Never used as training features."""

import csv
from collections import Counter, defaultdict
from datetime import date, datetime
from functools import lru_cache
from pathlib import Path

RAW = Path(__file__).resolve().parents[1] / "data/raw"
ORGS = (
    "ufc",
    "pfl",
    "one",
    "rizin",
    "ksw",
    "lfa",
    "oktagon",
    "cage-warriors",
    "invicta",
    "jungle-fight",
    "bellator",
)


def rows(name):
    with (RAW / (name + ".csv")).open(encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def iso(day):
    return (
        datetime.strptime(day, "%B %d, %Y").date().isoformat()
        if "," in day
        else day[:10]
    )


def age(dob, day):
    if len(dob) != 10 or not day:
        return None
    return int(day[:4]) - int(dob[:4]) - int(day[5:] < dob[5:])


def duration(r):
    try:
        m, s = map(int, r["time"].split(":"))
        n = int(float(r["round"]))
        if 1 <= n <= 5 and 0 <= s < 60 and 0 < m * 60 + s <= 300:
            return (n - 1) * 300 + m * 60 + s
    except (ValueError, TypeError):
        pass
    return None


def bouts(org):
    for r in rows("event_cards" if org == "ufc" else org + "/fights"):
        if r.get("discipline", "").lower() not in ("", "mma") or not r["event_date"]:
            continue
        a, b = r["fighter_1"], r["fighter_2"]
        if (
            a
            and b
            and r["winner"] in (a, b)
            and r["method"] not in ("NC", "Overturned")
        ):
            yield iso(r["event_date"]), r


@lru_cache(maxsize=12)
def ledger(org):
    if org not in ORGS:
        return []
    return [
        [
            d,
            r["weight_class"],
            r["winner"],
            r["fighter_1"] if r["winner"] == r["fighter_2"] else r["fighter_2"],
            r["method"],
            duration(r),
        ]
        for d, r in sorted(bouts(org), key=lambda x: x[0])
    ]


def update(a, b, win):
    return a + 32 * (win - 1 / (1 + 10 ** ((b - a) / 400)))


def score(elo, recent, efficiency):
    return round(elo + 60 * (sum(recent) / len(recent) - 0.5) + 60 * (efficiency - 0.5))


@lru_cache(maxsize=2)
def explore(today, career_only=False):
    aliases = {r["alias"]: r["canonical"] for r in rows("name_aliases")}

    def name(n):
        return aliases.get(n, n)

    roster = {name(r["name"]): r for r in rows("roster_watch")}
    former = {
        name(r["name"]) for r in rows("status_overrides") if r["status"] == "former"
    }
    origins = {
        name(r["name"]): r["country_code"]
        for r in rows("fighter_origins")
        if r["country_code"]
    }
    countries = {
        n: (r["country_codes"].split("|")[0].strip() or origins.get(n, "")).lower()
        for n, r in roster.items()
    }
    origins.update({n: c for n, c in countries.items() if c})
    active = {n for n, r in roster.items() if r["status"] == "active"} - former
    photos = {
        name(r["name"]): r["image_url"]
        for r in rows("fighter_photos")
        if r["image_url"].startswith("/fighter-photos/")
    }
    gyms = {r["slug"]: r["name"] for r in rows("gyms")}
    teams = defaultdict(Counter)
    for r in rows("gym_fighters"):
        n = name(r["fighter"].replace("✓", "").strip())
        if n in active and n in origins and r["gym_slug"] in gyms:
            teams[origins[n]][gyms[r["gym_slug"]]] += 1

    stats = {}
    for r in rows("fight_stats"):
        if r["sig_landed"].isdigit():
            stats[iso(r["event_date"]), name(r["fighter"]), name(r["opponent"])] = int(
                r["sig_landed"]
            )
    ratings = defaultdict(lambda: 1500.0)
    series = defaultdict(list)
    recent = defaultdict(list)
    strikes = defaultdict(list)
    divisions = {}
    nations = defaultdict(lambda: defaultdict(lambda: [0, 0]))
    for day, r in sorted(bouts("ufc"), key=lambda item: item[0]):
        a, b = name(r["fighter_1"]), name(r["fighter_2"])
        if a == b or day > today:
            continue
        previous = {a: ratings[a], b: ratings[b]}
        for n, other in ((a, b), (b, a)):
            win = int(name(r["winner"]) == n)
            ratings[n] = update(previous[n], previous[other], win)
            recent[n].append(win)
            hit = stats.get((day, n, other))
            taken = stats.get((day, other, n))
            if hit is not None and taken is not None:
                strikes[n].append((hit, taken))
            else:
                strikes[n].append((0, 0))
            landed = sum(x for x, _ in strikes[n][-5:])
            total = sum(x + y for x, y in strikes[n][-5:])
            value = score(ratings[n], recent[n][-5:], (landed + 25) / (total + 50))
            series[n].append([day, value])
            if r["weight_class"] and "Catch" not in r["weight_class"]:
                divisions[n] = r["weight_class"]
            code = origins.get(n)
            if code and origins.get(other) and code != origins[other]:
                nations[code][day[:4]][1] += 1
                nations[code][day[:4]][0] += win
    if career_only:
        return dict(series)
    champions = []
    for r in rows("title_reigns"):
        n = name(r["champion"])
        if r["date_won"] and r["title_type"] == "undisputed":
            champions.append(
                [
                    n,
                    origins.get(n, ""),
                    r["is_current"] == "True",
                    age(roster.get(n, {}).get("dob", ""), r["date_won"]),
                    r["date_won"],
                    r["division"],
                ]
            )
    board = []
    for n in sorted(active):
        if not series[n]:
            continue
        history = series[n]
        days = (date.fromisoformat(today) - date.fromisoformat(history[-1][0])).days
        penalty = min(60, max(0, days - 365) // 30 * 5)
        board.append(
            dict(
                name=n,
                code=origins.get(n, ""),
                division=divisions.get(n, ""),
                age=age(roster[n]["dob"], today),
                wins=sum(recent[n]),
                history=history,
                rating=history[-1][1] - penalty,
                penalty=penalty,
                photo=photos.get(n),
            )
        )
    board.sort(key=lambda x: -x["rating"])
    prospects = []
    for org in ORGS[1:-1]:
        for r in rows(org + "/fighters"):
            if (
                r["status"] != "active"
                or not r["wins"].isdigit()
                or not r["losses"].isdigit()
            ):
                continue
            if (
                int(r["wins"]) >= 4
                and int(r["losses"]) == 0
                and r["last_fight_date"] >= str(int(today[:4]) - 1)
                and r["last_fight_date"] <= today
                and org != "one"
            ):
                prospects.append([org, r["name"], int(r["wins"]), r["weight_class"]])
    market = (
        {r["fight_key"]: r for r in rows("market_open")}
        if (RAW / "market_open.csv").exists()
        else {}
    )
    results = []
    weights = {
        (d, frozenset((r["fighter_1"], r["fighter_2"]))): r["weight_class"]
        for d, r in bouts("ufc")
    }
    for r in rows("prediction_log"):
        if (
            r["correct"] not in ("True", "False")
            or not r["logged_at"]
            or r["logged_at"] >= r["event_date"]
        ):
            continue
        m = market.get(r["fight_key"])
        favorite = ""
        if m:
            favorite = m["a"] if float(m["price_a"]) < float(m["price_b"]) else m["b"]
        results.append(
            dict(
                day=r["event_date"],
                division=weights.get(
                    (r["event_date"], frozenset((r["fighter_1"], r["fighter_2"]))), ""
                ),
                winner=r["winner"],
                pick=r["predicted_winner"],
                confidence=float(r["confidence"]),
                favorite=favorite,
                market=m,
            )
        )
    return dict(
        day=today,
        board=board,
        champions=champions,
        nations=nations,
        teams={k: list(v.most_common(5)) for k, v in teams.items()},
        prospects=sorted(prospects, key=lambda x: -x[2]),
        results=results,
    )
