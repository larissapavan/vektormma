from fastapi.testclient import TestClient

from scripts import bout_book, private_desk
from scripts.ranking_audit import inspect_table


def test_access_and_preview(tmp_path, monkeypatch):
    client = TestClient(private_desk.app)
    monkeypatch.delenv("VEKTOR_DESK_KEY", raising=False)
    assert client.get("/").status_code == 401
    monkeypatch.setenv("VEKTOR_DESK_KEY", "x" * 40)
    client.auth = ("editor", "x" * 40)
    assert client.get("/").status_code == 200
    assert client.post("/edit", json={}).status_code == 403
    monkeypatch.setattr(private_desk.editorial, "RAW", tmp_path)
    f = tmp_path / "rankings.csv"
    f.write_text("category,fighter,rank,rank_change\nB,A,1,\nB,C,2,\n")
    response = client.post(
        "/edit",
        headers={"X-Desk": "1"},
        json=dict(
            action="ranking",
            org="ufc",
            athlete="C",
            event="B",
            value="1",
            source="https://example.com",
        ),
    )
    assert len(response.json()["preview"]) == 2
    assert not (tmp_path / "editorial.json").exists()
    assert "C,2" in f.read_text()


def test_bout_history_excludes_same_day_and_other_sports(monkeypatch):
    def fixture(_):
        return [
            dict(
                event_name=day,
                event_date=day,
                fighter_1="A",
                fighter_2="B",
                winner="A",
                discipline=sport,
            )
            for day, sport in [
                ("2026-01-01", "MMA"),
                ("2026-01-02", "Kickboxing"),
                ("2026-01-03", "MMA"),
            ]
        ]

    monkeypatch.setattr(bout_book, "rows", fixture)
    bout_book.index.cache_clear()
    try:
        report = bout_book.lookup("one", "2026-01-03", "2026-01-03", "A", "B")
        assert report["fighters"][0]["total"] == 1
        assert report["fighters"][1]["wins"] == 0
        assert bout_book.lookup("missing", "a", "b", "c", "d") is None
    finally:
        bout_book.index.cache_clear()


def test_interim_is_not_a_duplicate():
    entries = [
        dict(fighter=n, rank="0", status=s, category="A")
        for n, s in [("A", "champion"), ("B", "interim")]
    ]
    assert (
        inspect_table("one", entries, {"last_success": "2026-01-01"}, "2026-01-02")
        == []
    )
    assert inspect_table("one", entries, {}, "2026-01-02")[0][1] == "source"


def test_operations_is_private_and_restricts_response(monkeypatch):
    client = TestClient(private_desk.app)
    monkeypatch.setenv("VEKTOR_DESK_KEY", "x" * 40)
    assert client.get("/operations").status_code == 401
    monkeypatch.setattr("scripts.check_site.fetch", lambda url, attempts: (200, '{"status":"ok","other":42}'))
    client.auth = ("editor", "x" * 40)
    response = client.get("/operations")
    assert response.headers["cache-control"] == "no-store"
    assert response.json()["health"]["status"] == "ok"
    assert "other" not in response.text
