"""Private UFC card follows, baseline predictions and official-result review."""

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel

from backend.app.rate_limit import limiter
from backend.app.services.card_follow import follow_card, followed_row, review_card
from backend.app.services.event_page_service import EVENT_SLUG_ALIASES, get_event_page
from backend.app.services.membership import database, has_premium, member
from backend.app.services.results_service import _picks_by_fight
from backend.app.services.track_record_service import load_log

router = APIRouter(prefix="/membership/cards", tags=["membership"])


class FollowAction(BaseModel):
    following: bool


@router.get("")
@limiter.limit("20/minute")
def list_followed(request: Request, response: Response):
    response.headers["Cache-Control"] = "private, no-store"
    account = member(request)
    if not has_premium(account):
        return {"premium": False, "cards": []}
    with database() as db:
        rows = db.execute(
            "SELECT * FROM followed_cards WHERE member_id = ? ORDER BY saved_at DESC",
            (account["id"],),
        ).fetchall()
    picks = _picks_by_fight(load_log()) if rows else {}
    cards = []
    for row in rows:
        slug = EVENT_SLUG_ALIASES.get(row["slug"], row["slug"])
        event = get_event_page(slug, picks)
        changes = sum(bool(fight["change"]) for fight in review_card(row, event)["fights"]) if event else None
        cards.append({
            "slug": slug, "name": event["name"] if event else row["name"], "date": row["event_date"],
            "status": event["status"] if event else None, "changes": changes,
        })
    return {"premium": True, "cards": cards}


@router.get("/{slug}")
@limiter.limit("30/minute")
def get_review(request: Request, response: Response, slug: str):
    response.headers["Cache-Control"] = "private, no-store"
    account = member(request)
    if not has_premium(account):
        return {"premium": False, "review": None}
    canonical = EVENT_SLUG_ALIASES.get(slug, slug)
    with database() as db:
        row = followed_row(db, account["id"], canonical)
    if row is None:
        return {"premium": True, "review": None}
    event = get_event_page(canonical)
    if event is None:
        raise HTTPException(404, "Event not found")
    return {"premium": True, "review": review_card(row, event)}


@router.post("/{slug}")
@limiter.limit("15/minute")
def set_follow(request: Request, response: Response, slug: str, payload: FollowAction):
    response.headers["Cache-Control"] = "private, no-store"
    account = member(request, required=True)
    if not has_premium(account):
        raise HTTPException(403, "Premium access required")
    canonical = EVENT_SLUG_ALIASES.get(slug, slug)
    event = get_event_page(canonical) if payload.following else None
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        saved = followed_row(db, account["id"], canonical)
        if not payload.following:
            if saved:
                db.execute("DELETE FROM followed_cards WHERE member_id = ? AND slug = ?", (account["id"], saved["slug"]))
            return {"premium": True, "review": None}
        if event is None:
            raise HTTPException(404, "Event not found")
        if saved is None:
            if event["status"] != "upcoming" or not event["fights"]:
                raise HTTPException(409, "The original card can only be saved before results arrive")
            follow_card(db, account["id"], event)
            saved = followed_row(db, account["id"], canonical)
    return {"premium": True, "review": review_card(saved, event)}
