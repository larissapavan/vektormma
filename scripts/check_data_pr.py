"""Reject changes outside the generated data files before automatic publication."""

import os
import subprocess
import sys
from pathlib import PurePosixPath

EXACT_FILES = {
    "frontend/public/profiles.json",
    "frontend/public/mma-updates.json",
    "frontend/public/og/manifest.json",
    *(f"frontend/src/seo/{name}.json" for name in (
        "athletes", "athleteDetails", "pages", "events", "eventDetails", "recentResults", "dailyQuiz",
    )),
}
DIRECTORIES = {
    "data/raw/": {".csv", ".json"},
    "frontend/public/fighter-photos/": {".jpg", ".jpeg", ".png", ".webp"},
    "frontend/public/og/": {".jpg", ".jpeg", ".png", ".webp"},
}


def rejected_paths(diff: bytes) -> list[str]:
    entries = diff.split(b"\0")
    rejected = []
    for header, raw_path in zip(entries[:-1:2], entries[1::2], strict=True):
        old_mode, new_mode, _, _, status = header.removeprefix(b":").split()
        path = os.fsdecode(raw_path)
        allowed = path in EXACT_FILES or any(
            path.startswith(directory) and PurePosixPath(path).suffix in extensions
            for directory, extensions in DIRECTORIES.items()
        )
        if (
            not allowed or status not in {b"A", b"M", b"D"}
            or old_mode not in {b"000000", b"100644"} or new_mode not in {b"000000", b"100644"}
        ):
            rejected.append(path)
    return rejected


def main(base: str, head: str) -> int:
    diff = subprocess.check_output(["git", "diff", "--raw", "-z", "--no-renames", base, head, "--"])
    rejected = rejected_paths(diff)
    for path in rejected:
        print(f"File outside the automatic data publishing policy: {path!r}")
    return int(bool(rejected))


if __name__ == "__main__":
    sys.exit(main(*sys.argv[1:]))
