from fastapi import APIRouter, Query, Request, Response

from backend.app.rate_limit import limiter
from backend.app.schemas.rankings import RankingCategory
from backend.app.services.elo_service import get_elo_leaderboard
from backend.app.services.rankings_service import get_rankings

router = APIRouter(tags=["rankings"])


@router.get("/rankings", response_model=list[RankingCategory])
@limiter.limit("60/minute")
def rankings(request: Request, response: Response) -> list[RankingCategory]:
    response.headers["Cache-Control"] = "public, max-age=1800"
    return [RankingCategory(**category) for category in get_rankings()]


@router.get("/rankings/elo")
@limiter.limit("60/minute")
def elo_rankings(
    request: Request,
    response: Response,
    division: str | None = Query(
        default=None, description="Filter by weight class or division."
    ),
    active_only: bool = Query(
        default=True, description="Filter for active fighters only."
    ),
    limit: int = Query(
        default=50, ge=1, le=200, description="Max number of ranked fighters."
    ),
) -> list[dict]:
    response.headers["Cache-Control"] = "public, max-age=600"
    return get_elo_leaderboard(division=division, active_only=active_only, limit=limit)


@router.get("/explorer")
@limiter.limit("40/minute")
def explorer(request: Request, response: Response, org: str = ""):
    from datetime import datetime, timezone
    from scripts.explorer import explore, ledger

    response.headers["Cache-Control"] = "public, max-age=1800"
    if org and org != "rising":
        return ledger(org)
    stats = explore(datetime.now(timezone.utc).date().isoformat())
    if org == "rising":
        leaders: dict[str, dict] = {}
        for entry in stats["board"]:
            trend = entry["history"]
            if len(trend) < 4:
                continue
            gain = trend[-1][1] - trend[-4][1]
            for code in ("all", entry["code"]):
                if gain > leaders.get(code, {}).get("gain", 0):
                    leaders[code] = {"name": entry["name"], "gain": gain}
        return leaders
    return stats


@router.get("/career-comparison")
@limiter.limit("30/minute")
def compare_careers(
    request: Request,
    response: Response,
    a: str = Query(max_length=120),
    b: str = Query(max_length=120),
):
    from datetime import date
    from scripts.competition import compare

    response.headers["Cache-Control"] = "public, max-age=1800"
    return compare(a, b, date.today().isoformat())


@router.get("/team-form/{slug}")
@limiter.limit("30/minute")
def team_form(request: Request, response: Response, slug: str):
    from datetime import date
    from scripts.competition import gym_form

    response.headers["Cache-Control"] = "public, max-age=1800"
    return gym_form(slug, date.today().isoformat())


@router.get("/bout-book")
@limiter.limit("45/minute")
def bout_book(
    request: Request,
    response: Response,
    org: str = Query(max_length=24),
    event: str = Query(max_length=400),
    day: str = Query(max_length=10),
    a: str = Query(max_length=140),
    b: str = Query(max_length=140),
):
    from fastapi import HTTPException
    from scripts.bout_book import lookup

    result = lookup(org, event, day, a, b)
    if not result:
        raise HTTPException(404, "Unknown bout")
    response.headers["Cache-Control"] = "public, max-age=300"
    return result


@router.get("/intelligence")
@limiter.limit("20/minute")
def intelligence_report(request: Request, response: Response):
    from datetime import date
    from scripts.competition import intelligence

    response.headers["Cache-Control"] = "public, max-age=1800"
    return intelligence(date.today().isoformat())
