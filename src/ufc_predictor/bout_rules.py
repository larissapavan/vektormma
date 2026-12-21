"""Non-professional or alternate rules on otherwise mixed MMA cards."""

# Keep the original event result and URL, but don't count it as pro MMA.
# Sherdog: Michael Obodozie 453421 (amateur), Robin Chaloupka 299965
# (exhibition). Underground is the promotion's distinct ruleset.
_OKTAGON = {
    "oktagon-78-cologne/#fight-1294": "Amateur MMA",
    "tipsport-cage-game-2/#fight-1579": "Exhibition",
    "oktagon-vemola-vs-marpo/#fight-389": "Boxing",
    # Four three-minute rounds on a mixed card. Neither meeting with
    # Krcmar appears in Lengal's pro MMA log. Do not infer a sport.
    "oktagon-vemola-vs-marpo/#fight-478": "Unconfirmed",
    "undg-last-man-standing/#fight-330": "Underground",
    "undg-last-man-standing/#fight-320": "Underground",
    "undg-super-finale/#fight-257": "Underground",
    "undg-super-finale/#fight-256": "Underground",
    "undg-6/#fight-243": "Underground",
    "undg-5/#fight-233": "Underground",
    "undg-4/#fight-220": "Underground",
    "undg-3/#fight-211": "Underground",
    "undg-2/#fight-203": "Underground",
}


def bout_discipline(row: dict) -> str:
    explicit = (row.get("discipline") or "").strip()
    prefix = "https://oktagonmma.com/en/events/"
    url = row.get("fight_url") or ""
    return explicit or (
        _OKTAGON.get(url[len(prefix) :], "") if url.startswith(prefix) else ""
    )
