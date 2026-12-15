from fastapi import APIRouter, HTTPException, Query, Request, Response

from backend.app.dependencies import get_prediction_service
from backend.app.rate_limit import limiter
from backend.app.schemas.data_info import DataInfoResponse
from backend.app.schemas.fight_history import FightRecord
from backend.app.schemas.orgs import OrgEvent, OrgFighter, OrgInfo, OrgRankingCategory
from backend.app.schemas.prediction import UpcomingPick
from backend.app.services.crossorg_service import ufc_names_for_org, ufc_photos
from backend.app.services.org_service import (
    _name_key,
    get_org,
    get_org_data_info,
    get_org_events,
    get_org_fighter_fights,
    get_org_fighters,
    get_org_rankings,
    get_org_upcoming_events,
    get_org_upcoming_predictions,
    list_orgs,
)
from backend.app.services.upcoming_picks_service import ORG_PREDICTIONS_DISABLED, upcoming_picks
from backend.app.utils.columns import columns_response, events_to_columns, to_columns

router = APIRouter(prefix="/orgs", tags=["organisations"])
RESULTS_CACHE = "public, max-age=60, s-maxage=60, must-revalidate"


def _known_org(org_id: str) -> str:
    try:
        return get_org(org_id).id
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("", response_model=list[OrgInfo])
@limiter.limit("60/minute")
def organisations(request: Request, response: Response) -> list[OrgInfo]:
    """The organisations served by the generic endpoints below (the UFC keeps its own, older endpoints)."""
    response.headers["Cache-Control"] = "public, max-age=3600"
    return [
        OrgInfo(id=org.id, name=org.name, short_name=org.short_name, tagline=org.tagline, sources=list(org.sources))
        for org in list_orgs()
    ]


@router.get("/{org_id}/fighters", response_model=None)
@limiter.limit("60/minute")
def org_fighters(
    request: Request,
    response: Response,
    org_id: str,
    limit: int | None = Query(default=None, ge=1, le=5000),
    offset: int = Query(default=0, ge=0),
    columns: bool = Query(default=False, description="Answer one column per field instead of one object per fighter (smaller)."),
) -> list[OrgFighter] | Response:
    fighters = get_org_fighters(_known_org(org_id))
    headers = {"Cache-Control": RESULTS_CACHE, "X-Total-Count": str(len(fighters))}
    response.headers.update(headers)
    page = fighters[offset : offset + limit] if limit is not None else fighters[offset:]
    ufc_names, photos = ufc_names_for_org(org_id), ufc_photos()
    result = []
    for fighter in page:
        ufc_name = ufc_names.get(_name_key(fighter["name"]))
        # One person, one photo: a fighter this organization has no photo of takes the one the UFC profile has.
        image_url = fighter["image_url"] or (photos.get(_name_key(ufc_name)) if ufc_name else None)
        result.append(OrgFighter(**{**fighter, "image_url": image_url}, ufc_name=ufc_name))
    return columns_response(to_columns([fighter.model_dump() for fighter in result]), headers) if columns else result


@router.get("/{org_id}/fighters/{name}/fights", response_model=list[FightRecord])
@limiter.limit("60/minute")
def org_fighter_fights(request: Request, response: Response, org_id: str, name: str) -> list[FightRecord]:
    org = _known_org(org_id)
    try:
        fights = get_org_fighter_fights(org, name)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    response.headers["Cache-Control"] = RESULTS_CACHE
    return [FightRecord(**fight) for fight in fights]


@router.get("/{org_id}/events", response_model=None)
@limiter.limit("60/minute")
def org_events(
    request: Request,
    response: Response,
    org_id: str,
    columns: bool = Query(default=False, description="Answer one column per field instead of one object per event and fight (smaller)."),
) -> list[OrgEvent] | Response:
    events = [OrgEvent(**event) for event in get_org_events(_known_org(org_id))]
    headers = {"Cache-Control": RESULTS_CACHE}
    response.headers.update(headers)
    return columns_response(events_to_columns([event.model_dump() for event in events]), headers) if columns else events


@router.get("/{org_id}/events/upcoming", response_model=list[OrgEvent])
@limiter.limit("60/minute")
def org_upcoming_events(request: Request, response: Response, org_id: str) -> list[OrgEvent]:
    events = get_org_upcoming_events(_known_org(org_id))
    response.headers["Cache-Control"] = RESULTS_CACHE
    return [OrgEvent(**event) for event in events]


@router.get("/{org_id}/predict/upcoming", response_model=list[UpcomingPick])
@limiter.limit("30/minute")
def org_upcoming_predictions(request: Request, response: Response, org_id: str) -> list[UpcomingPick]:
    org = _known_org(org_id)
    if org in ORG_PREDICTIONS_DISABLED:
        raise HTTPException(status_code=404, detail="Predictions are unavailable for this organization.")
    response.headers["Cache-Control"] = "public, max-age=600"
    service = get_prediction_service()
    if service is None:
        return []
    picks = upcoming_picks(org, get_org_upcoming_events(org), lambda: get_org_upcoming_predictions(org, service))
    return [UpcomingPick(**pick) for pick in picks]


@router.get("/{org_id}/rankings", response_model=list[OrgRankingCategory])
@limiter.limit("60/minute")
def org_rankings(request: Request, response: Response, org_id: str) -> list[OrgRankingCategory]:
    rankings = get_org_rankings(_known_org(org_id))
    response.headers["Cache-Control"] = "public, max-age=1800"
    return [OrgRankingCategory(**category) for category in rankings]


@router.get("/{org_id}/data-info", response_model=DataInfoResponse)
@limiter.limit("60/minute")
def org_data_info(request: Request, response: Response, org_id: str) -> DataInfoResponse:
    info = get_org_data_info(_known_org(org_id))
    response.headers["Cache-Control"] = "public, max-age=300"
    return DataInfoResponse(**info)
