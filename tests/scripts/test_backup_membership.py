import sqlite3
from contextlib import closing
from pathlib import Path

import pytest

from backend.app.services.membership import database
from scripts.backup_membership import backup_membership


def test_backup_includes_committed_wal_data_and_can_be_opened_as_a_restore(tmp_path, monkeypatch):
    source = tmp_path / "live.sqlite3"
    monkeypatch.setenv("MEMBERSHIP_DB", str(source))
    with database():
        pass
    snapshot = tmp_path / "backup.sqlite3"
    with closing(sqlite3.connect(source)) as live:
        live.execute("PRAGMA journal_mode=WAL")
        live.execute("INSERT INTO members (id, email) VALUES ('1', 'test@example.test')")
        live.execute("INSERT INTO mma_favorites VALUES ('1', 'fighter', 'ufc', 'athlete')")
        live.commit()
        assert Path(f"{source}-wal").stat().st_size > 0
        backup_membership(source, snapshot)

    monkeypatch.setenv("MEMBERSHIP_DB", str(snapshot))
    with database() as restored:
        assert restored.execute("SELECT email FROM members").fetchone()[0] == "test@example.test"
        assert restored.execute("SELECT item_id FROM mma_favorites").fetchone()[0] == "athlete"
    assert snapshot.stat().st_mode & 0o777 == 0o600
    contents = snapshot.read_bytes()
    with pytest.raises(FileExistsError):
        backup_membership(source, snapshot)
    assert snapshot.read_bytes() == contents


def test_backup_does_not_create_a_database_if_the_source_is_missing(tmp_path):
    source = tmp_path / "missing.sqlite3"
    snapshot = tmp_path / "backup.sqlite3"
    with pytest.raises(sqlite3.OperationalError):
        backup_membership(source, snapshot)
    assert not source.exists()
    assert not snapshot.exists()
