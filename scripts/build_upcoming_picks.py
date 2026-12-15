"""Work out the model's pick for every announced fight, for the UFC and each other organisation, and save them.

    python -m scripts.build_upcoming_picks

Writes data/raw/upcoming_picks.json, which the API reads on its first request instead of working the picks out then
(backend/app/services/upcoming_picks_service.py). Run by the daily refresh (scripts/update_all.py) after the cards and
the model are in place; each list carries the signature it was made for, so a stale one is simply not used.
"""

from __future__ import annotations

import time

from backend.app.routers.prediction import _predict_all_upcoming
from backend.app.services.events_service import get_upcoming_events
from backend.app.services.org_service import get_org_upcoming_events, get_org_upcoming_predictions, list_orgs
from backend.app.services.upcoming_picks_service import ORG_PREDICTIONS_DISABLED, UFC_KEY, write_snapshot


def main() -> bool:
    from backend.app.services.prefight_service import build_prediction_service

    started = time.perf_counter()
    service = build_prediction_service()
    lists = {UFC_KEY: (get_upcoming_events(), [pick.model_dump() for pick in _predict_all_upcoming(service)])}
    for org in list_orgs():
        if org.id not in ORG_PREDICTIONS_DISABLED:
            lists[org.id] = (get_org_upcoming_events(org.id), get_org_upcoming_predictions(org.id, service))
    path = write_snapshot(lists)
    counts = ", ".join(f"{key} {len(picks)}" for key, (_, picks) in lists.items() if picks)
    print(f"[info] upcoming picks saved to {path.name} in {time.perf_counter() - started:.0f} s ({counts})")
    return True


if __name__ == "__main__":
    raise SystemExit(0 if main() else 1)
