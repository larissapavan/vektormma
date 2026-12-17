from pydantic import BaseModel


class FightResult(BaseModel):
    fighter_1: str
    fighter_2: str
    winner: str | None = None
    weight_class: str | None = None
    method: str | None = None
    method_detail: str | None = None
    round: int | None = None
    time: str | None = None
    fight_url: str | None = None
    referee: str | None = None
    num_rounds: int | None = None
    title_fight: bool | None = None
    bmf_title: bool = False
    interim_title: bool = False
    result: str | None = None
    result_details: str | None = None
    card_segment: str | None = None  # "main" | "prelims" | "early_prelims"; None when the source does not say


class EventSummary(BaseModel):
    name: str
    date: str | None = None
    starts_at: str | None = None
    venue_time_zone: str | None = None
    location: str | None = None
    fight_count: int
    fights: list[FightResult]
    event_url: str | None = None
    slug: str | None = None  # the address of the event's page, /events/<slug>
