"""Non-professional or alternate rules on otherwise mixed MMA cards."""

# Keep the original event result and URL, but don't count it as pro MMA.
# Sherdog: Michael Obodozie 453421 (amateur), Robin Chaloupka 299965
# (exhibition). Underground is the promotion's distinct ruleset.
_OKTAGON = {
    # Bartl (109553) lists Rousal and Cibinski under pro exhibitions.
    "oktagon-35/#fight-524": "Exhibition",
    "undg-2/#fight-197": "Exhibition",
    # Bartl vs Magnor: no division, three 3-minute rounds, absent
    # from the 18-16 professional record. Keep the result visible.
    "oktagon-42/#fight-647": "Unconfirmed",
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
    # Asplund (407940) vs Jones, listed in Fight History - Amateur.
    if url == "https://www.sherdog.com/events/LFA-142-Amorim-vs-Nichols-94550#fight-12":
        return explicit or "Amateur MMA"
    return explicit or (
        _OKTAGON.get(url[len(prefix) :], "") if url.startswith(prefix) else ""
    )
