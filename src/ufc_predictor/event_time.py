from datetime import date, datetime, time


def parse_scheduled_start(value: object) -> datetime | None:
    """A scheduled start must identify an instant, including its UTC offset."""
    if not isinstance(value, str):
        return None
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError:
        return None
    return parsed if parsed.utcoffset() is not None else None


def structured_event_start(value: object, local_day: date) -> str:
    """Reject placeholders at local midnight and mismatches with the published local day."""
    start = parse_scheduled_start(value)
    if start is None or start.date() != local_day or start.time() == time.min:
        return ""
    return start.isoformat()
