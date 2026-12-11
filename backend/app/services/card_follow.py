"""Keep the first pre-event forecast and compare it to the current UFC card."""

import json

from backend.app.services.cancelled_fights_service import load_cancelled_rows
from backend.app.services.event_page_service import EVENT_SLUG_ALIASES, slugify
from backend.app.services.results_service import _pair


def card_fights(event):
    rows = []
    for fight in event["fights"]:
        pick = fight.get("pick")
        rows.append({
            "fighter_1": fight["fighter_1"], "fighter_2": fight["fighter_2"],
            "prediction": {"winner": pick["predicted_winner"], "probability": pick["confidence"]} if pick else None,
        })
    return rows


def follow_card(db, member_id, event):
    db.execute(
        "INSERT INTO followed_cards (member_id, slug, name, event_date, snapshot) VALUES (?, ?, ?, ?, ?) "
        "ON CONFLICT(member_id, slug) DO NOTHING",
        (member_id, event["slug"], event["name"], event["date"], json.dumps(card_fights(event))),
    )


def followed_row(db, member_id, slug):
    rows = db.execute("SELECT * FROM followed_cards WHERE member_id = ? ORDER BY saved_at DESC", (member_id,))
    return next((row for row in rows if EVENT_SLUG_ALIASES.get(row["slug"], row["slug"]) == slug), None)


def _confirmed_cancellations(event, date):
    event_key = slugify(event["name"])
    return {
        _pair(row["fighter_1"], row["fighter_2"]): row["reason"]
        for row in load_cancelled_rows()
        if row["event_date"] == date and (
            event_key == slugify(row["event_name"]) or event_key.startswith(f'{slugify(row["event_name"])}-')
        )
    }


def review_card(saved, event):
    baseline = json.loads(saved["snapshot"])
    current = {_pair(row["fighter_1"], row["fighter_2"]): row for row in event["fights"]}
    forecasts = {_pair(row["fighter_1"], row["fighter_2"]): row["prediction"] for row in card_fights(event)}
    original_pairs = {_pair(row["fighter_1"], row["fighter_2"]) for row in baseline}
    removed = original_pairs - current.keys()
    added = current.keys() - original_pairs
    cancellations = _confirmed_cancellations(event, saved["event_date"]) if removed else {}
    rows = []
    for original in baseline:
        key = _pair(original["fighter_1"], original["fighter_2"])
        official = current.get(key)
        before, after = original["prediction"], forecasts.get(key)
        change = None
        if official is None:
            change = "cancelled" if key in cancellations else "removed"
        elif official["outcome"] == "pending" and before != after:
            if not before or not after or (
                before["winner"] != after["winner"] or
                round(before["probability"] * 100) != round(after["probability"] * 100)
            ):
                change = "prediction"
        rows.append({
            **original, "current_prediction": after, "winner": official["winner"] if official else None,
            "outcome": official["outcome"] if official else None, "change": change, "reason": cancellations.get(key),
            "replaces": None,
        })
    for key, official in current.items():
        if key in added:
            candidates = [previous for previous in removed if set(previous).intersection(key)]
            # A shared fighter is only a hint when more than one pairing fits.
            replaced = None
            if len(candidates) == 1 and sum(bool(set(candidates[0]).intersection(new)) for new in added) == 1:
                replaced = next(
                    row for row in baseline if _pair(row["fighter_1"], row["fighter_2"]) == candidates[0]
                )
            rows.append({
                "fighter_1": official["fighter_1"], "fighter_2": official["fighter_2"], "prediction": None,
                "current_prediction": forecasts[key], "winner": official["winner"], "outcome": official["outcome"],
                "change": "added", "reason": None,
                "replaces": {"fighter_1": replaced["fighter_1"], "fighter_2": replaced["fighter_2"]} if replaced else None,
            })
    return {"saved_at": saved["saved_at"], "fights": rows}
