"""Pre-bout records confined to one promotion and discipline."""

from collections import defaultdict
from functools import lru_cache
from scripts.explorer import ORGS, rows, iso


@lru_cache(maxsize=11)
def index(org):
    if org not in ORGS:
        raise ValueError("Unknown promotion")
    files = (
        ["event_cards", "upcoming_events", "manual_fights"]
        if org == "ufc"
        else [org + "/fights"]
    )
    cards = {}
    histories = defaultdict(list)
    for filename in files:
        for r in rows(filename):
            a, b = r["fighter_1"], r["fighter_2"]
            if not (a and b and r["event_date"]):
                continue
            day = iso(r["event_date"])
            sport = r.get("discipline") or "MMA"
            key = (r["event_name"], day, *sorted((a, b)))
            if key in cards:
                continue
            winner = r.get("winner")
            cards[key] = dict(
                sport=sport,
                weight=r.get("weight_class"),
                winner=winner,
                method=r.get("method"),
                round=r.get("round"),
                time=r.get("time"),
            )
            if winner not in (a, b) or r.get("method") in ("NC", "Overturned"):
                continue
            for n, other in ((a, b), (b, a)):
                histories[n, sport].append(
                    (day, other, winner == n, r.get("method") or "")
                )
    return cards, histories


def lookup(org, event, day, a, b):
    if org not in ORGS:
        return None
    cards, histories = index(org)
    bout = cards.get((event, day, *sorted((a, b))))
    if not bout:
        return None

    def record(name):
        prior = sorted(
            (x for x in histories.get((name, bout["sport"]), []) if x[0] < day),
            reverse=True,
        )
        return dict(
            name=name,
            wins=sum(x[2] for x in prior),
            total=len(prior),
            recent=prior[:5],
            meetings=[x for x in prior if x[1] in (a, b)],
        )

    return dict(**bout, event=event, day=day, org=org, fighters=[record(a), record(b)])
