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


# The source timestamp can be in a broadcaster's zone. Resolve the venue
# independently and leave unrecognized locations without a venue zone.
_VENUE_ZONES = {
    "cleveland, ohio, usa": "America/New_York",
    "dallas, texas, usa": "America/Chicago",
    "las vegas, nevada, usa": "America/Los_Angeles",
    "sydney, australia": "Australia/Sydney",
    "toronto, ontario, canada": "America/Toronto",
    "bangkok, thailand": "Asia/Bangkok",
    "tokyo, japan": "Asia/Tokyo",
    "yokohama, japan": "Asia/Tokyo",
    "dubai": "Asia/Dubai",
    "dubai, united arab emirates": "Asia/Dubai",
    "dubai, uae": "Asia/Dubai",
    "lyon, france": "Europe/Paris",
    "casablanca, morocco": "Africa/Casablanca",
    "pretoria, south africa": "Africa/Johannesburg",
}


def venue_time_zone(location: str | None) -> str | None:
    parts = [part.strip().casefold() for part in (location or "").split(",")]
    for index in range(len(parts)):
        if zone := _VENUE_ZONES.get(", ".join(parts[index:])):
            return zone
    return None
