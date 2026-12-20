"""Look for stale ranking sources, duplicate positions and duplicate athletes."""

from collections import Counter
from datetime import date, timedelta


def inspect_table(org, table, refresh, today):
    if not table or org == "bellator":
        return []
    findings = []
    cutoff = (date.fromisoformat(today) - timedelta(days=7)).isoformat()
    checked = (refresh.get("last_success") or "")[:10]
    if refresh.get("failing_since") or not checked or checked < cutoff:
        findings.append([org, "source", checked or "unknown"])
    for field in ("rank", "fighter"):
        counts = Counter(
            (r["category"], r[field])
            for r in table
            if not (field == "rank" and r.get("status") == "interim")
        )
        for (category, value), n in counts.items():
            if n > 1:
                findings.append([org, field, category, value, n])
    return findings
