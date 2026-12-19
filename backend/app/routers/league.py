"""Opt-in competition, separate from the private picks stored on a device."""
from datetime import datetime, timezone
from itertools import groupby

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field

from backend.app.rate_limit import limiter
from backend.app.services.event_page_service import get_event_page
from backend.app.services.membership import auth_ready, database, member
from backend.app.services.results_service import _picks_by_fight
from backend.app.services.track_record_service import load_log

router = APIRouter(prefix="/membership/league", tags=["membership"])


class Choice(BaseModel):
    slug: str = Field(min_length=1, max_length=250)
    a: str = Field(min_length=1, max_length=150)
    b: str = Field(min_length=1, max_length=150)
    winner: str = Field(min_length=1, max_length=150)


def validate(card, choice, now):
    if not card or not card.get("starts_at") or not card.get("date") or card["status"] != "upcoming":
        raise HTTPException(409, "Card unavailable")
    start = datetime.fromisoformat(card["starts_at"].replace("Z", "+00:00"))
    if not start.tzinfo or now >= start:
        raise HTTPException(409, "Card locked")
    pair = sorted([choice.a, choice.b])
    if pair[0] == pair[1] or choice.winner not in pair or not any(
        sorted([f["fighter_1"], f["fighter_2"]]) == pair and f["outcome"] == "pending"
        for f in card["fights"]
    ):
        raise HTTPException(422, "Invalid matchup")
    return pair


@router.post("")
@limiter.limit("40/minute")
def play(request: Request, response: Response, choice: Choice):
    response.headers["Cache-Control"] = "private, no-store"
    account = member(request, required=True)
    card = get_event_page(choice.slug)
    if not card:
        raise HTTPException(404, "Missing card")
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        a, b = validate(card, choice, datetime.now(timezone.utc))
        db.execute("INSERT OR IGNORE INTO league_players(member_id) VALUES (?)", (account["id"],))
        db.execute(
            """INSERT INTO league_choices(member_id, slug, day, a, b, winner) VALUES (?,?,?,?,?,?)
               ON CONFLICT(member_id,day,a,b) DO UPDATE SET winner=excluded.winner, slug=excluded.slug""",
            (account["id"], card["slug"], card["date"], a, b, choice.winner),
        )
    return {"saved": True}


@router.get("")
@limiter.limit("20/minute")
def board(request: Request, response: Response):
    response.headers["Cache-Control"] = "private, no-store"
    if not auth_ready():
        return {"enabled": False, "rows": [], "mine": []}
    account = member(request)
    with database() as db:
        rows = db.execute("""SELECT p.id, p.member_id, c.slug,c.day,c.a,c.b,c.winner
            FROM league_choices c JOIN league_players p USING(member_id) ORDER BY c.day,c.slug,c.rowid""").fetchall()
    snapshots = _picks_by_fight(load_log()) if rows else {}
    scores, mine = [], []
    # Cards are stored main event first. Score in scheduled order, independently of ballot submission order.
    for (day, slug), entries in groupby(rows, key=lambda r: (r["day"], r["slug"])):
        card = get_event_page(slug, snapshots)
        if not card or card["date"] != day:
            continue
        ballots: dict[tuple[str, str], list] = {}
        for row in entries:
            ballots.setdefault((row["a"], row["b"]), []).append(row)
            if account and account["id"] == row["member_id"]:
                mine.append({key: row[key] for key in ("day", "a", "b", "winner")})
        for fight in reversed(card["fights"]):
            a, b = sorted([fight["fighter_1"], fight["fighter_2"]])
            if fight["outcome"] != "win" or fight["winner"] not in (a, b):
                continue
            for row in ballots.pop((a, b), []):
                scores.append({
                    "player": f"V-{row['id']:04d}",
                    "own": bool(account and account["id"] == row["member_id"]),
                    "day": day,
                    "correct": row["winner"] == fight["winner"],
                    "model": (fight.get("pick") or {}).get("correct"),
                })
    return {"enabled": True, "rows": scores, "mine": mine}
