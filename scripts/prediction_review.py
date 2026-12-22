"""Report settled pre-event picks by division, confidence and recent event dates."""

import csv
from datetime import datetime
from functools import cache
import json
from collections import defaultdict
from pathlib import Path
from statistics import mean

RAW = Path(__file__).resolve().parents[1] / "data/raw"


@cache
def aliases():
    with (RAW / "name_aliases.csv").open() as stream:
        return {r["alias"]: r["canonical"] for r in csv.DictReader(stream)}


def key(row):
    day = row["event_date"]
    if "," in day:
        day = datetime.strptime(day, "%B %d, %Y").date().isoformat()
    return day, tuple(
        sorted(aliases().get(n, n) for n in (row["fighter_1"], row["fighter_2"]))
    )


def metrics(rows):
    if not rows:
        return {"n": 0}
    return {
        "n": len(rows),
        "accuracy": round(mean(y for p, y in rows), 4),
        "confidence": round(mean(p for p, y in rows), 4),
        "brier": round(mean((p - y) ** 2 for p, y in rows), 4),
    }


def review(log, cards):
    classes = {key(c): c["weight_class"] or "Unknown" for c in cards}
    settled = {}
    for row in sorted(log, key=lambda r: r["logged_at"]):
        if (
            not row["logged_at"]
            or row["logged_at"] >= row["event_date"]
            or row["correct"] not in {"True", "False"}
        ):
            continue
        p = float(row["confidence"])
        if not 0.5 <= p <= 1:
            raise ValueError(row["fight_key"])
        settled.setdefault(key(row), (p, int(row["correct"] == "True")))
    dates = sorted({d for d, _ in settled})
    groups = defaultdict(list)
    for k, (p, y) in settled.items():
        band = min(9, int(p * 10))
        for label in (
            "overall",
            "division/" + classes.get(k, "Unknown"),
            f"confidence/{band * 10}-{band * 10 + 10}",
            "recent" if k[0] in dates[-4:] else "earlier",
        ):
            groups[label].append((p, y))
    return {"dates": dates, "metrics": {k: metrics(v) for k, v in groups.items()}}


if __name__ == "__main__":
    with (
        (RAW / "prediction_log.csv").open() as log,
        (RAW / "event_cards.csv").open() as cards,
    ):
        print(json.dumps(review(csv.DictReader(log), csv.DictReader(cards)), indent=2))
