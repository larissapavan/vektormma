from scripts.check_data_pr import rejected_paths


def entry(path, old="100644", new="100644", status="M"):
    return f":{old} {new} a b {status}\0{path}\0".encode()


def test_accepts_generated_data_and_images():
    assert rejected_paths(
        entry("data/raw/one/fights.csv")
        + entry("frontend/src/seo/dailyQuiz.json")
        + entry("frontend/public/og/manifest.json")
        + entry("frontend/public/og/athletes/old.jpg", new="000000", status="D")
    ) == []


def test_rejects_code_assets_and_unsafe_modes():
    paths = [
        ".github/workflows/ci.yml",
        "backend/app/main.py",
        "data/raw/script.py",
        "frontend/public/og/unsafe.svg",
    ]
    diff = b"".join(entry(path) for path in paths)
    diff += entry("data/raw/link.csv", old="000000", new="120000", status="A")
    diff += entry("data/raw/executable.csv", new="100755")
    assert rejected_paths(diff) == [*paths, "data/raw/link.csv", "data/raw/executable.csv"]
