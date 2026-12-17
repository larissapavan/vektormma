"""International agenda, catalogue search and account-synced favorites."""

import csv
import io
import json
from datetime import date
from typing import Annotated, Any, Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field

from backend.app.rate_limit import limiter
from backend.app.services.membership import database, has_premium, member
from backend.app.services.mma_library import agenda_nationalities, csv_cell, event_rows, favorite_changes, favorite_schedule, fighter_rows, filter_events, item, same_event_slug, search_library
from backend.app.services.org_service import list_orgs

router = APIRouter(prefix="/mma", tags=["mma"])


AgendaTimeZone = Annotated[str | None, Query(max_length=64, pattern=r"^(venue|UTC|[A-Za-z_]+/[A-Za-z0-9_+/-]+)$")]


def _agenda_zone(time_zone: AgendaTimeZone = None):
    if time_zone and time_zone != "venue":
        try:
            ZoneInfo(time_zone)
        except (ZoneInfoNotFoundError, ValueError) as exc:
            raise HTTPException(422, "Unknown time zone") from exc
    return time_zone


def _org(org):
    if org and org != "ufc" and org not in {entry.id for entry in list_orgs()}:
        raise HTTPException(404, "Unknown organization")
    return org


@router.get("/agenda")
@limiter.limit("40/minute")
def agenda(request: Request, response: Response, upcoming: bool = True, org: str | None = None,
           country: str | None = Query(None, pattern=r"^[A-Z]{2}$"), q: str = Query("", max_length=100),
           offset: int = Query(0, ge=0), limit: int = Query(24, ge=1, le=200), start: date | None = None,
           end: date | None = None, market: str | None = Query(None, pattern=r"^[A-Z]{2}$"),
           nationality: str | None = Query(None, pattern=r"^[A-Z]{2}$"),
           time_zone: str | None = Depends(_agenda_zone)):
    response.headers["Cache-Control"] = "public, max-age=120"
    if start and end and start > end:
        raise HTTPException(422, "Invalid date range")
    rows = filter_events(upcoming, _org(org), country, q, start.isoformat() if start else None,
                         end.isoformat() if end else None, market, nationality=nationality, time_zone=time_zone)
    return {"events": rows[offset:offset + limit], "total": len(rows)}


@router.get("/nationalities")
@limiter.limit("40/minute")
def nationalities(request: Request, response: Response) -> list[str]:
    response.headers["Cache-Control"] = "public, max-age=3600"
    return agenda_nationalities()


@router.get("/search")
@limiter.limit("40/minute")
def search(request: Request, response: Response, q: str = Query(..., min_length=2, max_length=100),
           org: str | None = None, kind: Literal["event", "fighter"] | None = None):
    response.headers["Cache-Control"] = "public, max-age=120"
    return {"items": [row for row in search_library(q, _org(org)) if not kind or row["kind"] == kind][:32]}


class Favorite(BaseModel):
    kind: Literal["event", "fighter"]
    org: str = Field(min_length=1, max_length=32)
    id: str = Field(min_length=1, max_length=200)
    saved: bool


@router.get("/favorites")
@limiter.limit("30/minute")
def favorites(request: Request, response: Response):
    response.headers["Cache-Control"] = "private, no-store"
    account = member(request, required=True)
    with database() as db:
        saved = db.execute("SELECT kind, org, item_id FROM mma_favorites WHERE member_id = ?", (account["id"],)).fetchall()
    events = {(row["org"], row["id"]): row for row in [*event_rows(False), *event_rows(True)]} if any(row["kind"] == "event" for row in saved) else {}
    result = []
    for row in saved:
        kind, org, key = row
        entry = events.get((org, key)) if kind == "event" else {"name": key}
        if kind == "event" and entry is None:
            entry = next((event for (provider, slug), event in events.items()
                          if provider == org and same_event_slug(key, slug)), None)
        if entry:
            result.append({**item(kind, org, entry), "id": key})
    return {"items": result}


@router.get("/favorite-alerts")
@limiter.limit("25/minute")
def favorite_alerts(request: Request, response: Response):
    response.headers["Cache-Control"] = "private, no-store"
    account = member(request, required=True)
    with database() as db:
        rows = db.execute("SELECT * FROM mma_favorite_snapshots WHERE member_id = ?", (account["id"],)).fetchall()
    if not rows:
        return {"alerts": []}
    upcoming = event_rows(True, include_lineup=True)
    past_by_org: dict[str, dict[str, dict[str, Any]]] = {}
    for row in event_rows(False):
        past_by_org.setdefault(row["org"], {})[row["id"]] = row
    scheduled_by_org: dict[str, set[str]] = {}
    for event in upcoming:
        scheduled_by_org.setdefault(event["org"], set()).add(event["id"])
    combined = {}
    for row in rows:
        current = favorite_schedule(row["kind"], row["org"], row["item_id"], upcoming)
        for alert in favorite_changes(json.loads(row["snapshot"]), current, past_by_org.get(row["org"], {}), scheduled_by_org.get(row["org"], set())):
            combined[(alert["kind"], alert["event"]["path"])] = alert
    return {"alerts": list(combined.values())}


@router.post("/favorite-alerts/acknowledge")
@limiter.limit("15/minute")
def acknowledge_alerts(request: Request, response: Response):
    response.headers["Cache-Control"] = "private, no-store"
    account = member(request, required=True)
    upcoming = event_rows(True, include_lineup=True)
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        rows = db.execute("SELECT kind, org, item_id FROM mma_favorites WHERE member_id = ?", (account["id"],)).fetchall()
        db.executemany(
            "INSERT INTO mma_favorite_snapshots VALUES (?, ?, ?, ?, ?) "
            "ON CONFLICT DO UPDATE SET snapshot=excluded.snapshot",
            [
                (account["id"], kind, org, item_id, json.dumps(favorite_schedule(kind, org, item_id, upcoming)))
                for kind, org, item_id in rows
            ],
        )
    return {"ok": True}


@router.post("/favorites")
@limiter.limit("30/minute")
def save_favorite(request: Request, response: Response, value: Favorite):
    response.headers["Cache-Control"] = "private, no-store"
    account = member(request, required=True)
    org = _org(value.org)
    key = (account["id"], value.kind, org, value.id)
    if value.saved:
        valid = (
            any(row["name"] == value.id for row in fighter_rows(org)) if value.kind == "fighter" else
            any(row["org"] == org and row["id"] == value.id for upcoming in (True, False) for row in event_rows(upcoming))
        )
        if not valid:
            raise HTTPException(404, "Item not found")
    snapshot = json.dumps(favorite_schedule(value.kind, org, value.id, event_rows(True, include_lineup=True))) if value.saved else None
    with database() as db:
        if value.saved:
            db.execute("INSERT INTO mma_favorites VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING", key)
            db.execute("INSERT INTO mma_favorite_snapshots VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING", (*key, snapshot))
        else:
            db.execute("DELETE FROM mma_favorites WHERE member_id = ? AND kind = ? AND org = ? AND item_id = ?", key)
            db.execute("DELETE FROM mma_favorite_snapshots WHERE member_id = ? AND kind = ? AND org = ? AND item_id = ?", key)
    return {"saved": value.saved}


@router.get("/export")
@limiter.limit("10/minute")
def export(request: Request, org: str | None = None, country: str | None = Query(None, pattern=r"^[A-Z]{2}$"),
           q: str = Query("", max_length=100), start: date | None = None, end: date | None = None,
           upcoming: bool = False, nationality: str | None = Query(None, pattern=r"^[A-Z]{2}$"),
           time_zone: str | None = Depends(_agenda_zone)):
    if not has_premium(member(request, required=True)):
        raise HTTPException(403, "Premium access required")
    if start and end and start > end:
        raise HTTPException(422, "Invalid date range")
    rows = filter_events(upcoming, _org(org), country, q, start.isoformat() if start else None, end.isoformat() if end else None,
                         nationality=nationality, time_zone=time_zone)
    output = io.StringIO()
    fields = ["org", "name", "date", "location", "country", "fight_count", "source_url"]
    writer = csv.writer(output)
    writer.writerow(fields)
    writer.writerows([csv_cell(row[field]) for field in fields] for row in rows)
    return Response("\ufeff" + output.getvalue(), media_type="text/csv", headers={
        "Cache-Control": "private, no-store", "Content-Disposition": 'attachment; filename="vektor-mma-events.csv"',
    })


class ResearchFighter(BaseModel):
    org: str = Field(min_length=1, max_length=32)
    name: str = Field(min_length=1, max_length=200)


class ResearchRequest(BaseModel):
    first: ResearchFighter
    second: ResearchFighter
    first_start: date | None = None
    first_end: date | None = None
    second_start: date | None = None
    second_end: date | None = None
    division: str = Field("", max_length=100)
    method: Literal["", "ko", "submission", "decision", "other"] = ""


@router.post("/research")
@limiter.limit("15/minute")
def research(request: Request, response: Response, query: ResearchRequest):
    from backend.app.services.mma_library import research_fights, summarize_research

    response.headers["Cache-Control"] = "private, no-store"
    if not has_premium(member(request, required=True)):
        raise HTTPException(403, "Premium access required")
    selections = [
        (query.first, query.first_start, query.first_end),
        (query.second, query.second_start, query.second_end),
    ]
    results = []
    divisions: set[str] = set()
    for fighter, start, end in selections:
        org = _org(fighter.org)
        if start and end and start > end:
            raise HTTPException(422, "Invalid date range")
        if not any(row["name"] == fighter.name for row in fighter_rows(org)):
            raise HTTPException(404, "Fighter not found")
        fights = research_fights(org, fighter.name)
        divisions.update(row["weight_class"] for row in fights if row.get("weight_class"))
        results.append(summarize_research(
            fights, query.division, start.isoformat() if start else "", end.isoformat() if end else "9999", query.method,
        ))
    return {"results": results, "divisions": sorted(divisions)}
