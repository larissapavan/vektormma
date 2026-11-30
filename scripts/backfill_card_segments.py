"""Fill data/raw/card_segments.csv (main card, prelims, early prelims) for the UFC cards already stored.

    python -m scripts.backfill_card_segments                 every year from 1993
    python -m scripts.backfill_card_segments --since 2020    from 2020 on
    python -m scripts.backfill_card_segments --dry-run       count, write nothing

The daily ESPN refresh (scripts/scrape_espn.py) keeps the file up to date from then on. The part of the card comes from
the start time ESPN gives each bout on its scoreboard: one request per year. Older cards, whose bouts all share one start
time on ESPN, get no part and are shown as a single list.
"""

from __future__ import annotations

import argparse
import time
from datetime import date

from scripts.scrape_espn import (
    CARD_SEGMENT_FIELDS,
    CARD_SEGMENTS_PATH,
    REQUEST_DELAY_SECONDS,
    Catalog,
    EspnClient,
    load_tables,
    record_segments,
    save_csv,
)

FIRST_YEAR = 1993


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--since", type=int, default=FIRST_YEAR, help="first year to scan")
    parser.add_argument("--until", type=int, default=date.today().year + 1, help="last year to scan")
    parser.add_argument("--dry-run", action="store_true", help="count what would change without writing")
    args = parser.parse_args(argv)

    tables, _ = load_tables()
    catalog = Catalog(tables.fighters, tables.career)
    client = EspnClient()
    total = 0
    for year in range(args.since, args.until + 1):
        events = client.scoreboard(date(year, 1, 1), date(year, 12, 31))
        changed = record_segments(events, tables, catalog)
        split = sum(1 for event in events if len({bout.start for bout in event.bouts if bout.start}) > 1)
        print(f"[info] {year}: {len(events)} eventos, {split} com card dividido, {changed} lutas com parte do card nova")
        total += changed
        time.sleep(REQUEST_DELAY_SECONDS)
    print(f"[info] {total} lutas com parte do card nova ou corrigida")
    if not args.dry_run and total:
        rows = sorted(tables.segments, key=lambda row: (row["event_date"], row["fighter_1"]))
        save_csv(CARD_SEGMENTS_PATH, CARD_SEGMENT_FIELDS, rows)
        print(f"[info] {CARD_SEGMENTS_PATH.name} atualizado ({len(rows)} lutas)")


if __name__ == "__main__":
    main()
