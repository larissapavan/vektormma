"""Track observed schedule changes, never infer cancellations from missing data."""

from datetime import date


def compare(previous, current, cancelled, now):
    timeline = []
    gaps = []
    departures = []

    def record(key, kind, row, detail):
        org, day, a, b = key.split("|")
        timeline.append(
            [now, org, day, row["event"], kind, a + " × " + b, detail, row["source"]]
        )

    for key, row in previous.items():
        if key in current:
            continue
        org, day, a, b = key.split("|")
        if day < now[:10]:
            continue
        departures.append(key)
        if key in cancelled:
            continue
        gaps.append(key)
        record(key, "removed", row, "")
    for key, row in current.items():
        prior = previous.get(key)
        if prior:
            for field in ("weight", "time", "segment", "order"):
                if prior.get(field) and row.get(field) and prior[field] != row[field]:
                    record(key, field, row, prior[field] + " → " + row[field])
        else:
            org, day, a, b = key.split("|")
            replaced = [
                k.split("|")[2:]
                for k in departures
                if k.startswith(org + "|" + day + "|")
                and previous[k]["event"] == row["event"]
                and ({a, b}.intersection(k.split("|")[2:]) - {"TBD", "TBA", ""})
            ]
            if len(replaced) == 1:
                record(key, "replacement", row, " × ".join(replaced[0]))
            else:
                record(key, "added", row, "")
    return timeline, gaps


def conflicts(current, roster):
    bookings = {
        n: d
        for key in current
        for org, d, a, b in [key.split("|")]
        if org == "ufc"
        for n in (a, b)
    }
    return [
        [r["name"], bookings[r["name"]], r["next_fight"]]
        for r in roster
        if r.get("next_fight")
        and r["name"] in bookings
        and abs(
            (
                date.fromisoformat(bookings[r["name"]])
                - date.fromisoformat(r["next_fight"])
            ).days
        )
        > 1
    ]
