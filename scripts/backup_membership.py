"""Create and verify a private SQLite snapshot of the membership database."""

import argparse
import os
import sqlite3
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory


def backup_membership(source: Path, destination: Path) -> None:
    with TemporaryDirectory(dir=destination.parent) as staging:
        snapshot = Path(staging) / "membership.sqlite3"
        # SQLite's backup API includes committed changes in the WAL while the site is running.
        with (
            closing(sqlite3.connect(source.resolve().as_uri() + "?mode=ro", uri=True)) as live,
            closing(sqlite3.connect(snapshot)) as backup,
        ):
            live.backup(backup)
            if backup.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
                raise ValueError("The snapshot failed the SQLite integrity check.")
            if not backup.execute("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='members'").fetchone():
                raise ValueError("The snapshot does not contain the membership table.")

        snapshot.chmod(0o600)
        # The copy is complete before it becomes visible and an existing backup cannot be replaced.
        os.link(snapshot, destination)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("destination", type=Path, help="a new file in a private backup directory")
    args = parser.parse_args()
    source = os.getenv("MEMBERSHIP_DB", "").strip()
    if not source:
        parser.error("Set MEMBERSHIP_DB to the database file on the API's persistent volume.")
    try:
        backup_membership(Path(source), args.destination)
    except (OSError, ValueError, sqlite3.Error) as exc:
        parser.exit(1, f"Backup failed: {exc}\n")
    print("SQLite backup created and verified.")


if __name__ == "__main__":
    main()
