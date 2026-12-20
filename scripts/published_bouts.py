"""Keep completed bouts when an event feed returns a partial snapshot."""

import re
import unicodedata
from collections import defaultdict


RESULT_FIELDS = ("winner", "outcome", "method", "method_detail", "round", "time")


def has_result(row: dict) -> bool:
    if row.get("winner") or row.get("outcome") in {"draw", "no_contest"}:
        return True
    method = (row.get("method") or "").strip().lower()
    if "winner" not in row:  # UFC's UFCStats table records the method without the winner.
        return bool(method) and method not in {"cancelled", "canceled", "pending"}
    return method in {"draw", "no contest", "nc", "n/c"}


def _name(text: str | None) -> str:
    ascii_text = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", ascii_text.lower())


def _keys(row: dict) -> list[tuple]:
    pair = tuple(sorted(_name(row.get(field, "")) for field in ("fighter_1", "fighter_2")))
    if not all(pair):
        return []
    event = row.get("event_slug") or (row.get("event_name"), row.get("event_date"))
    url = row.get("fight_url")
    return ([("url", url, pair)] if url else []) + [("card", event, pair)]


def _matches(previous: list[dict], current: list[dict]):
    by_key = defaultdict(list)
    for index, row in enumerate(current):
        for key in _keys(row):
            by_key[key].append(index)
    used = set()
    for old in previous:
        if not has_result(old):
            continue
        match = None
        for key in _keys(old):
            discipline = old.get("discipline")
            candidates = [
                index for index in by_key[key] if index not in used
                and (key[0] == "url" or not discipline or current[index].get("discipline") in (None, "", discipline))
            ]
            if candidates:
                match = max(candidates, key=lambda index: (current[index].get("discipline") == discipline, has_result(current[index])))
                used.add(match)
                break
        yield old, match


def missing_results(previous: list[dict], current: list[dict]) -> list[dict]:
    return [old for old, index in _matches(previous, [row for row in current if has_result(row)]) if index is None]


class ReusedBoutId(ValueError):
    def __init__(self, url: str):
        self.url = url
        super().__init__(f"{url}: the source reused the identifier of a completed bout for different fighters")


def preserve_results(previous: list[dict], fresh: list[dict]) -> list[dict]:
    """Keep published results omitted or reset to pending, with fresh rows taking precedence otherwise."""
    combined = list(fresh)
    urls = {row["fight_url"] for row in fresh if row.get("fight_url")}
    for old, index in _matches(previous, fresh):
        if index is None:
            url = old.get("fight_url")
            if url and url in urls:
                raise ReusedBoutId(url)
            combined.append(old)
            if url:
                urls.add(url)
        elif not has_result(fresh[index]):
            combined[index] = {**fresh[index], **{field: old[field] for field in RESULT_FIELDS if field in old}}
            # Keep the winner aligned with the spelling and corner of the refreshed pairing.
            winner = _name(old.get("winner", ""))
            if winner:
                combined[index]["winner"] = next(
                    (fresh[index][field] for field in ("fighter_1", "fighter_2") if _name(fresh[index][field]) == winner),
                    old["winner"],
                )
    return combined
