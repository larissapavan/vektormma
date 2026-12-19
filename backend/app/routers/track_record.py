from fastapi import APIRouter, Request, Response

from backend.app.rate_limit import limiter
from backend.app.schemas.track_record import TrackRecordResponse
from backend.app.services.track_record_service import get_track_record

router = APIRouter(tags=["track-record"])


@router.get("/track-record", response_model=TrackRecordResponse)
@limiter.limit("60/minute")
def track_record(request: Request, response: Response) -> TrackRecordResponse:
    response.headers["Cache-Control"] = "public, max-age=600"
    return TrackRecordResponse(**get_track_record())


@router.get("/track-record/history")
@limiter.limit("20/minute")
def history(request: Request, response: Response):
    """Publish only settled predictions, without premium snapshots or pending outcomes."""
    from backend.app.services.events_service import get_events
    from backend.app.services.track_record_service import _row, load_log

    response.headers["Cache-Control"] = "public, max-age=600"
    log = load_log()
    divisions = {
        (event.get("date"), *sorted((f["fighter_1"], f["fighter_2"]))): f.get("weight_class")
        for event in get_events() for f in event["fights"]
    }
    settled = log[log["correct"].isin(["True", "False"])].sort_values("event_date", ascending=False)
    return [
        {**_row(row), "division": divisions.get((row["event_date"], *sorted((row["fighter_1"], row["fighter_2"]))))}
        for _, row in settled.iterrows()
    ]
