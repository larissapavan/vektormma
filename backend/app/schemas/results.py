from pydantic import BaseModel

from backend.app.schemas.prediction import DataConfidence, MainFactor


class PredictionSnapshot(BaseModel):
    fighter_a: str
    fighter_b: str
    factors: list[MainFactor]
    data_confidence: DataConfidence | None = None


class ResultPick(BaseModel):
    """What the model said before the fight (data/raw/prediction_log.csv), and whether it was right."""

    predicted_winner: str
    confidence: float
    correct: bool | None = None  # None until the fight has a winner
    model: str | None = None
    logged_at: str | None = None
    snapshot: PredictionSnapshot | None = None


class ResultFight(BaseModel):
    fighter_1: str
    fighter_2: str
    winner: str | None = None
    outcome: str  # "win" | "draw" | "no_contest" | "pending"
    weight_class: str | None = None
    stage: str | None = None
    method: str | None = None
    method_detail: str | None = None
    round: int | None = None
    time: str | None = None
    title_fight: bool | None = None
    bmf_title: bool = False
    discipline: str | None = None
    card_segment: str | None = None  # "main" | "prelims" | "early_prelims"; None when the source does not say
    pick: ResultPick | None = None


class ResultEvent(BaseModel):
    org_id: str
    org_name: str
    name: str
    date: str
    location: str | None = None
    starts_at: str | None = None
    venue_time_zone: str | None = None
    fights: list[ResultFight]
    decided: int  # bouts with a result
    total: int
    slug: str | None = None  # the address of the event's page (UFC events only)


class RecentResultsResponse(BaseModel):
    since: str
    until: str
    events: list[ResultEvent]
    picks_resolved: int  # fights shown that have both a pick and a winner
    picks_correct: int


class EventLink(BaseModel):
    slug: str
    name: str
    date: str | None = None


class EventPage(BaseModel):
    """One UFC event on its own page: the card, official results and the model's saved picks."""

    broadcast_br: str | None = None
    slug: str
    org_id: str
    org_name: str
    name: str
    date: str | None = None
    starts_at: str | None = None
    venue_time_zone: str | None = None
    location: str | None = None
    source_url: str | None = None
    status: str  # "upcoming" | "in_progress" | "past"
    fights: list[ResultFight]
    decided: int
    total: int
    picks_resolved: int
    picks_correct: int
    previous: EventLink | None = None  # the UFC event before this one
    next: EventLink | None = None
