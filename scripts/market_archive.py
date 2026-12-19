"""Collect DraftKings opening prices from ESPN only for settled, pre-logged UFC picks."""

import csv
import time
from collections import defaultdict
from pathlib import Path
from urllib.parse import urlsplit

import requests

from scripts.explorer import iso

ROOT = Path(__file__).resolve().parents[1] / "data/raw"


def opening(item, names):
    prices = {}
    if item["provider"]["name"] != "DraftKings":
        return {}
    for side in ("homeAthleteOdds", "awayAthleteOdds"):
        line = item[side]
        athlete = urlsplit(line["athlete"]["$ref"]).path.split("/")[-1]
        price = float(line["open"]["moneyLine"]["decimal"])
        if not 1 < price < 1000 or athlete not in names:
            return {}
        prices[names[athlete]] = price
    return prices if len(prices) == 2 else {}


def collect():
    def read(name):
        with (ROOT / name).open(encoding="utf-8-sig") as f:
            return list(csv.DictReader(f))

    target = ROOT / "market_open.csv"
    history = read(target.name) if target.exists() else []
    seen = {row["fight_key"] for row in history}
    events = defaultdict(dict)
    for r in read("fight_stats.csv"):
        events[r["espn_event_id"], r["espn_competition_id"], iso(r["event_date"])][
            r["espn_athlete_id"]
        ] = r["fighter"]
    session = requests.Session()
    for row in read("prediction_log.csv"):
        if (
            row["fight_key"] in seen
            or row["correct"] not in ("True", "False")
            or not row["logged_at"]
            or row["logged_at"] >= row["event_date"]
        ):
            continue
        a, b = row["fighter_1"], row["fighter_2"]
        matches = [
            (e, c, names)
            for (e, c, day), names in events.items()
            if day == row["event_date"]
            and set(names.values()) == {a, b}
            and e.isdigit()
            and c.isdigit()
        ]
        if len(matches) != 1:
            continue
        e, c, names = matches[0]
        url = f"https://sports.core.api.espn.com/v2/sports/mma/leagues/ufc/events/{e}/competitions/{c}/odds"
        try:
            time.sleep(0.25)
            res = session.get(url, timeout=6)
            res.raise_for_status()
            for item in res.json()["items"]:
                prices = opening(item, names)
                if prices and prices[a] != prices[b]:
                    history.append(
                        dict(
                            fight_key=row["fight_key"],
                            a=a,
                            b=b,
                            price_a=prices[a],
                            price_b=prices[b],
                            url=url,
                        )
                    )
                    break
        except (requests.RequestException, KeyError, TypeError, ValueError):
            print("Missing opening prices", c)
    if history:
        with target.open("w", encoding="utf8", newline="") as f:
            out = csv.DictWriter(f, fieldnames=list(history[0]), lineterminator="\n")
            out.writeheader()
            out.writerows(history)
    print(len(history), "paired prices")


if __name__ == "__main__":
    collect()
