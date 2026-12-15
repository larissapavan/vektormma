"""The model's pick for every announced fight, for the UFC (key "ufc") and each other organisation (its id).

Working them out takes seconds (one profile and two model runs per fight: 2.6 s for the UFC cards on a laptop, about twice
that on the server), and it used to happen on the first visit after every start of the API, and on every visit for the
other organisations, which were not kept at all. So:

- the daily refresh writes them to data/raw/upcoming_picks.json (scripts/build_upcoming_picks.py), each list with the
  signature it was worked out for: the day, the model file, and the fights announced;
- the API answers from memory, then from that file when its signature is still today's, and works them out only when
  neither fits (a card changed after the refresh, a new day, a new model).

Picks depend on the day (ages, time since the last fight), which is why the day is part of the signature.
"""

from __future__ import annotations

import hashlib
import json
import logging
from collections.abc import Callable
from datetime import date
from pathlib import Path
from typing import Any

from src.ufc_predictor.config import PREFIGHT_MODEL_PATH, RAW_DATA_DIR

logger = logging.getLogger(__name__)

SNAPSHOT_PATH = RAW_DATA_DIR / "upcoming_picks.json"
UFC_KEY = "ufc"
ORG_PREDICTIONS_DISABLED = frozenset({"pfl", "one"})

_memory: dict[str, tuple[str, list[dict]]] = {}
_snapshot: dict = {"mtime": None, "data": {}}
_model_fingerprint: dict = {"mtime": None, "value": ""}


def model_fingerprint(path: Path = PREFIGHT_MODEL_PATH) -> str:
    """A short hash of the served model's file: picks worked out with another model do not count."""
    mtime = path.stat().st_mtime_ns if path.exists() else None
    if _model_fingerprint["mtime"] != mtime:
        _model_fingerprint.update(mtime=mtime, value=hashlib.sha1(path.read_bytes()).hexdigest()[:12] if path.exists() else "")
    return _model_fingerprint["value"]


def signature(events: list[dict], on: date | None = None, model: str | None = None) -> str:
    """The day, the model and every announced pair of every card, as one short string."""
    cards = [
        [event.get("name"), event.get("date"), [[fight.get("fighter_1"), fight.get("fighter_2"), fight.get("weight_class")] for fight in event.get("fights", [])]]
        for event in events
    ]
    text = json.dumps([(on or date.today()).isoformat(), model if model is not None else model_fingerprint(), cards], sort_keys=True, default=str)
    return hashlib.sha1(text.encode("utf-8")).hexdigest()[:16]


def _read_snapshot(path: Path) -> dict:
    mtime = path.stat().st_mtime_ns if path.exists() else None
    if _snapshot["mtime"] != mtime:
        try:
            _snapshot["data"] = json.loads(path.read_text(encoding="utf-8")) if mtime is not None else {}
        except (OSError, ValueError):
            logger.warning("Could not read %s; upcoming picks will be worked out live.", path)
            _snapshot["data"] = {}
        _snapshot["mtime"] = mtime
    return _snapshot["data"]


def upcoming_picks(key: str, events: list[dict], compute: Callable[[], list[dict]], path: Path | None = None) -> list[dict]:
    """The picks for `key`'s announced `events`: from memory, from the daily file, or worked out by `compute`."""
    path = path or SNAPSHOT_PATH
    current = signature(events)
    remembered = _memory.get(key)
    if remembered and remembered[0] == current:
        return remembered[1]
    stored = _read_snapshot(path).get(key)
    if isinstance(stored, dict) and stored.get("signature") == current and isinstance(stored.get("picks"), list):
        picks = stored["picks"]
    else:
        picks = compute()
    _memory[key] = (current, picks)
    return picks


def write_snapshot(lists: dict[str, tuple[list[dict], list[dict[str, Any]]]], path: Path | None = None) -> Path:
    """lists: key -> (the announced events, their picks). Written for the API to read on its first request."""
    path = path or SNAPSHOT_PATH
    content = {key: {"signature": signature(events), "picks": picks} for key, (events, picks) in lists.items()}
    path.write_text(json.dumps(content, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    return path


def clear_memory() -> None:
    _memory.clear()
