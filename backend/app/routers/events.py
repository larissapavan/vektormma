from fastapi import APIRouter, HTTPException, Query, Request, Response

from backend.app.rate_limit import limiter
from backend.app.schemas.events import EventSummary
from backend.app.schemas.results import EventPage
from backend.app.services.event_page_service import get_event_page, with_slugs
from backend.app.services.events_service import get_events, get_upcoming_events
from backend.app.utils.columns import columns_response, events_to_columns

router = APIRouter(tags=["events"])


@router.get("/events/upcoming", response_model=list[EventSummary])
@limiter.limit("60/minute")
def upcoming_events(request: Request, response: Response) -> list[EventSummary]:
    response.headers["Cache-Control"] = "public, max-age=300"
    return [EventSummary(**event) for event in with_slugs(get_upcoming_events())]


@router.get("/events", response_model=None)
@limiter.limit("60/minute")
def events(
    request: Request,
    response: Response,
    columns: bool = Query(default=False, description="Answer one column per field instead of one object per event and fight (smaller)."),
) -> list[EventSummary] | Response:
    headers = {"Cache-Control": "public, max-age=300"}
    response.headers.update(headers)
    found = [EventSummary(**event) for event in with_slugs(get_events())]
    return columns_response(events_to_columns([event.model_dump() for event in found]), headers) if columns else found


@router.get("/events/{slug}", response_model=EventPage)
@limiter.limit("60/minute")
def event_page(request: Request, response: Response, slug: str) -> EventPage:
    """One UFC event: the card, the official results and the model's saved picks, with the events before and after it."""
    found = get_event_page(slug)
    if found is None:
        raise HTTPException(status_code=404, detail="Event not found.")
    response.headers["Cache-Control"] = "public, max-age=300"
    from backend.app.services.mma_library import _event_metadata, _schedule_details

    verified = _event_metadata().get(f"ufc:{slug}")
    if isinstance(verified, dict):
        link = _schedule_details(verified, "BR")["broadcast_url"]
        if link and link.startswith("https://"):
            found = {**found, "broadcast_br": link}
    return EventPage(**found)
