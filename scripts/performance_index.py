"""Rebuild the descriptive UFC index and audit only pre-event observations."""

import csv
import json
import math
from collections import defaultdict
from datetime import datetime
from itertools import groupby
from pathlib import Path
from statistics import mean

ROOT = Path(__file__).resolve().parents[1]
SEO = ROOT / "frontend/src/seo"
WEIGHTS = (25, 20, 15, 15, 15, 10)


def raw(name):
    with (ROOT / "data/raw" / (name + ".csv")).open(encoding="utf-8-sig") as f:
        yield from csv.DictReader(f)


def summarize(rows):
    sample = rows[-5:]
    if len(sample) < 3:
        return None
    parts = [mean(values) for values in zip(*(row[2:] for row in sample))]
    return [
        round(sum(w * x for w, x in zip(WEIGHTS, parts)), 1),
        [round(x * 100) for x in parts],
        [
            [date, other, round(off * 100), round(defense * 100)]
            for date, other, _, _, off, defense, _, _ in sample
        ],
    ]


def shift(values):
    """Total variation distance across adjacent windows of 30 forecasts."""
    if len(values) < 60:
        return None
    groups = [values[-60:-30], values[-30:]]
    bins = [[min(9, int(x * 10)) for x in window] for window in groups]
    return round(
        sum(abs(bins[0].count(i) - bins[1].count(i)) for i in range(5, 10)) / 60, 3
    )


def build():
    events = json.loads((SEO / "events.json").read_text())
    cards = json.loads((SEO / "eventDetails.json").read_text())
    ids = defaultdict(set)
    stats = defaultdict(list)
    for r in raw("fight_stats"):
        if r["espn_athlete_id"]:
            ids[r["fighter"]].add(r["espn_athlete_id"])
        if not all(r[k] for k in ("event_date", "sig_landed", "sig_attempted")):
            continue
        date = datetime.strptime(r["event_date"], "%B %d, %Y").date().isoformat()
        hits, attempts = int(r["sig_landed"]), int(r["sig_attempted"])
        if 0 <= hits <= attempts and attempts:
            stats[date, r["fighter"], r["opponent"]].append((hits, attempts))
    ambiguous = {name for name, keys in ids.items() if len(keys) > 1}
    for name in sorted(ambiguous):
        print(
            f"::warning::Check conflicting athlete IDs for {name}. Excluded from index."
        )
    records = defaultdict(list)
    history = defaultdict(list)
    audit = defaultdict(list)
    baseline = []
    classes = {}
    seen = set()
    past = sorted(
        (e for e in events if e["status"] == "past" and e["date"]),
        key=lambda e: e["date"],
    )
    for date, group in groupby(past, key=lambda e: e["date"]):
        pending = []
        for event in group:
            for f in cards.get(event["slug"], []):
                a, b = f["a"], f["b"]
                key = (date, *sorted([a, b]))
                if a == b or key in seen or f["winner"] not in (a, b):
                    continue
                seen.add(key)
                classes[key] = f["weightClass"]
                if a in ambiguous or b in ambiguous:
                    continue
                left, right = summarize(history[a]), summarize(history[b])
                if left and right and date >= "2024-01-01" and left[0] != right[0]:
                    gap = left[1][1] - right[1][1]
                    baseline.append(
                        0.5 if gap == 0 else int((gap > 0) == (a == f["winner"]))
                    )
                    audit[date[:4]].append(
                        int((left[0] > right[0]) == (a == f["winner"]))
                    )
                for x, y in ((a, b), (b, a)):
                    won = int(x == f["winner"])
                    row = None
                    if len(stats[date, x, y]) == len(stats[date, y, x]) == 1:
                        (h, t), (k, u) = stats[date, x, y][0], stats[date, y, x][0]
                        opp = (sum(records[y]) + 1) / (len(records[y]) + 2)
                        row = (
                            date,
                            y,
                            opp,
                            won,
                            h / t,
                            1 - k / u,
                            h / (h + k) if h + k else 0.5,
                            1 if h > k else 0.5 if h == k else 0,
                        )
                    pending.append((x, won, row))
        for x, won, row in pending:
            records[x].append(won)
            if row:
                history[x].append(row)
    scores = defaultdict(list)
    logged = set()
    confidences = []
    for r in raw("prediction_log"):
        day = r["event_date"]
        key = (day, *sorted([r["fighter_1"], r["fighter_2"]]))
        division = classes.get(key)
        if (
            not division
            or key in logged
            or not r["resolved_at"]
            or not r["logged_at"]
            or r["logged_at"][:10] > day
            or r["correct"] not in ("True", "False")
        ):
            continue
        p = float(r["confidence"])
        if not 0.5 <= p <= 1:
            continue
        logged.add(key)
        confidences.append((day, key, p))
        y = int(r["correct"] == "True")
        scores[division].append(
            (y, (p - y) ** 2, -math.log(max(1e-15, p if y else 1 - p)))
        )
    drift = shift([p for _, _, p in sorted(confidences)])
    if drift is not None and drift >= 0.3:
        print(
            f"::warning::Prediction confidence distribution shifted (TV={drift}). Review model mix and card composition."
        )
    report = dict(
        drift=drift,
        baseline=sum(baseline),
        date=past[-1]["date"],
        years={k: [sum(v), len(v)] for k, v in audit.items()},
        divisions={
            k: [
                len(v),
                sum(x[0] for x in v),
                round(mean(x[1] for x in v), 3),
                round(mean(x[2] for x in v), 3),
            ]
            for k, v in sorted(scores.items())
        },
    )
    output = ROOT / "frontend/public"
    people = {
        name: summary
        for name, rows in sorted(history.items())
        if (summary := summarize(rows))
    }
    if len(people) < 100 or not audit:
        raise ValueError("Incomplete source coverage")
    for name, data in (("performance-index", people), ("performance-audit", report)):
        (output / (name + ".json")).write_text(
            json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"
        )
    print(
        len(people),
        report["years"],
        len(scores),
        len(logged),
        people.get("Alex Pereira"),
    )


if __name__ == "__main__":
    build()
