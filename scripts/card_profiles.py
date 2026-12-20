"""Seed directory entries only from unambiguous athlete links on published cards."""

import csv
from pathlib import Path
from urllib.parse import urlsplit

from scripts.validate_data import name_key


def reconcile(folder: Path):
    from scripts.scrape_pfl import clean_fighter_name

    path = folder / "fighters.csv"
    if not path.exists() or not (folder / "fights.csv").exists():
        return
    with path.open(encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        fields = reader.fieldnames
        rows = list(reader)
    if not rows or not fields or "profile_url" not in fields:
        return
    changed = False
    if folder.name == "pfl":
        for row in rows:
            cleaned = clean_fighter_name(row["name"])
            if cleaned and cleaned != row["name"]:
                row["name"] = cleaned
                changed = True
    names = {name_key(r["name"]) for r in rows}
    urls = {r["profile_url"].rstrip("/") for r in rows}
    slugs = {r.get("slug") for r in rows}
    with (folder / "fights.csv").open(encoding="utf-8-sig") as f:
        for fight in csv.DictReader(f):
            for side in ("fighter_1", "fighter_2"):
                name = fight[side].strip()
                url = fight.get(side + "_url", "")
                link = urlsplit(url)
                slug = link.path.rstrip("/").split("/")[-1]
                host = "onefc.com" if folder.name == "one" else "pflmma.com"
                if (
                    not name
                    or name.upper() in {"TBD", "TBA"}
                    or name_key(name) in names
                    or not slug
                    or link.scheme != "https"
                    or link.hostname not in (host, "www." + host)
                    or url.rstrip("/") in urls
                    or slug in slugs
                ):
                    continue
                rows.append(
                    dict(
                        name=name,
                        slug=slug,
                        profile_url=url,
                        circuit=fight.get("circuit", ""),
                    )
                )
                names.add(name_key(name))
                urls.add(url.rstrip("/"))
                slugs.add(slug)
                changed = True
    if changed:
        pending = path.with_suffix(".pending")
        with pending.open("w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(
                f,
                fieldnames=fields,
                lineterminator="\r\n" if b"\r\n" in path.read_bytes() else "\n",
            )
            writer.writeheader()
            writer.writerows(rows)
        pending.replace(path)


def refresh():
    raw = Path(__file__).resolve().parents[1] / "data/raw"
    for org in ("one", "pfl"):
        reconcile(raw / org)


if __name__ == "__main__":
    refresh()
