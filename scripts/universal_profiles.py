"""Build a public identity directory, without copying statistics into the prediction data."""

import csv
import json
from collections import defaultdict
from pathlib import Path

from scripts import directory_records
from scripts.scrape_pfl import PFL_CARD_NAMES
from backend.app.services import crossorg_service as cross
from backend.app.services import org_service as orgs
from backend.app.services import career_fights_service as careers

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw"
OUT = ROOT / "frontend/public/profiles.json"

# Explicit links across providers whose IDs cannot be compared.
REVIEWED = {
    # LFA 80 and 65 against Chepe Mariscal, listed as Jose on Sherdog.
    "https://www.espn.com/mma/fighter/_/id/3023804": "Steve Garcia",
    "https://www.espn.com/mma/fighter/_/id/4422355": "Joanderson Brito",
    "https://pflmma.com/superfights-fighter/francis-ngannou": "Francis Ngannou",
    "https://pflmma.com/regular-fighter/kayla-harrison": "Kayla Harrison",
    "https://www.onefc.com/athletes/demetrious-johnson/": "Demetrious Johnson",
    "https://pflmma.com/superfights-fighter/cris-cyborg": "Cristiane Justino",
    "https://www.espn.com/mma/fighter/_/id/2354564": "Cristiane Justino",
    "https://www.sherdog.com/fighter/Cristiane-Justino-14477": "Cristiane Justino",
}
MCKEE = {
    "https://www.espn.com/mma/fighter/_/id/3821379",
    "https://pflmma.com/superfights-fighter/aj-mckee",
    "https://www.sherdog.com/fighter/AJ-McKee-194637",
}


def key(name):
    return orgs._name_key(name.replace(".", ""))


def bouts(fights):
    return {
        (f["date"], key(f["opponent"]))
        for f in fights
        if f.get("date") and f.get("opponent") and (f.get("method") or f.get("result"))
    }


def confirmed(name, url, local, history, page, dob, other_dob):
    their_page = cross._sherdog_id(url)
    if dob and other_dob and dob != other_dob:
        return False
    if their_page and page:
        return their_page == page
    return bool(
        (dob and dob == other_dob)
        or REVIEWED.get(url) == name
        or local.intersection(history)
    )


def confirmed_published_merge(prior, members, ids, catalog, pages):
    """Keep the UFC address when all members of the old profiles share one Sherdog ID."""
    ufc = next((item for item in members if item[0] == "ufc"), None)
    page = pages.get(orgs._name_key(ufc[1])) if ufc else None
    if not page or not all(
        item in members for item, slug in ids.items() if slug in prior
    ):
        return None
    if any(
        cross._sherdog_id(catalog[item].get("profile_url")) != page
        for item in members if item != ufc
    ):
        return None
    return ids.get(ufc)


def one_mma_names(bouts):
    """Only use ONE career totals for athletes with exclusively documented MMA bouts."""
    disciplines = defaultdict(set)
    for bout in bouts:
        for side in ("fighter_1", "fighter_2"):
            disciplines[bout[side]].add((bout.get("discipline") or "").strip().upper())
    return {name for name, sports in disciplines.items() if sports == {"MMA"}}


def generate():
    with (RAW / "roster_watch.csv").open() as f:
        dates = {r["name"]: r["dob"] for r in csv.DictReader(f)}
    ufc_sources = defaultdict(set)
    records = {}
    with (RAW / "one/fights.csv").open(encoding="utf-8-sig") as stream:
        one_mma = one_mma_names(csv.DictReader(stream))
    for source in (
        "one",
        "pfl",
        "bellator",
        "lfa",
        "ksw",
        "rizin",
        "invicta",
        "cage-warriors",
        "jungle-fight",
        "oktagon",
    ):
        path = RAW / source / "fighters.csv"
        if not path.exists():
            continue
        with path.open(encoding="utf-8-sig") as f:
            for row in csv.DictReader(f):
                if (
                    (source != "one" or (row["name"] in one_mma and row.get("checked") and row.get("draws", "").isdigit()))
                    and row.get("career_record")
                    and row.get("wins", "").isdigit()
                    and row.get("losses", "").isdigit()
                ):
                    records[(source, row["name"])] = {
                        "wins": int(row["wins"]),
                        "losses": int(row["losses"]),
                        "draws": int(row.get("draws") or 0),
                        "nc": int(row.get("no_contests") or 0),
                        "checked": row.get("checked") or "",
                        "source": source,
                    }
    with (RAW / "fighters.csv").open() as f:
        for row in csv.DictReader(f):
            name = (row["first_name"] + " " + row["last_name"]).strip()
            ufc_sources[name].add(row["fighter_url"])
            if row["wins"].isdigit() and row["losses"].isdigit():
                records[("ufc", name)] = {
                    "wins": int(row["wins"]),
                    "losses": int(row["losses"]),
                    "draws": int(row["draws"] or 0),
                    "nc": 0,
                    "source": "ufc",
                    "checked": "",
                }
    groups = defaultdict(dict)
    aliases = defaultdict(list)
    reigns = defaultdict(list)
    with (RAW / "title_reigns.csv").open() as f:
        for row in csv.DictReader(f):
            reigns[key(row["champion"])].append(
                [
                    row["date_won"],
                    row["division"],
                    int(row["defenses_count"] or 0),
                    row["title_type"],
                ]
            )
    images = {}
    by_name = cross._ufc_index()
    pages = cross._sherdog_ids()
    histories = {}
    catalog = {}
    for row in cross.get_fighter_catalog().to_dict("records"):
        if orgs._name_key(row["name"]) in by_name:
            catalog["ufc", row["name"]] = row
    for org in orgs.ORGS:
        data = orgs._data(org)
        for fighter in data["fighters"]:
            name = fighter["name"]
            catalog[org, name] = fighter
            url = fighter["profile_url"] or ""
            normalized = orgs._name_key(name)
            candidate = by_name.get(
                orgs._name_key(cross.canonical_name(name) or name)
            ) or by_name.get(normalized)
            person = (
                url
                if url.startswith(
                    (
                        "https://www.espn.com/mma/fighter/_/id/",
                        "https://www.sherdog.com/fighter/",
                    )
                )
                else None
            )
            if url in MCKEE:
                person = "aj-mckee"
            if candidate:
                ufc = candidate[0]
                if ufc not in histories:
                    histories[ufc] = bouts(
                        (careers.get_career_history(ufc) or {}).get("fights", [])
                    )
                if confirmed(
                    ufc,
                    url,
                    bouts(data["history"].get(normalized, [])),
                    histories[ufc],
                    pages.get(orgs._name_key(ufc)),
                    dates.get(ufc),
                    fighter.get("dob"),
                ):
                    person = "ufc:" + ufc
                    groups[person]["ufc"] = ufc
                    images[person] = cross.ufc_photo(ufc)
            if not person:
                continue
            if org in groups[person] and groups[person][org] != name:
                aliases[person].append([org, name])
            else:
                groups[person][org] = name
            if not images.get(person):
                images[person] = fighter["image_url"]
    old = json.loads(OUT.read_text()) if OUT.exists() else {}
    ids = {
        (org, name): slug
        for slug, row in old.items()
        for org, name in [*row["names"].items(), *row.get("aliases", [])]
    }
    for original, card_name in PFL_CARD_NAMES.items():
        if ("pfl", original) in ids:
            ids.setdefault(("pfl", card_name), ids["pfl", original])
    for profile in old.values():
        for slug, members in profile.get("redirects", {}).items():
            for member in members:
                ids[tuple(member)] = slug
    result = {}
    for person, names in sorted(
        groups.items(), key=lambda pair: not pair[0].startswith("ufc:")
    ):
        if len(names) < 2:
            continue
        name = next(iter(names.values()))
        members = [*names.items(), *(tuple(item) for item in aliases[person])]
        prior = {ids[item] for item in members if item in ids}
        redirects = {}
        if len(prior) > 1:
            slug = confirmed_published_merge(prior, members, ids, catalog, pages)
            if slug is None:
                raise ValueError(f"Check conflicting profile IDs: {sorted(prior)}")
            redirects = {
                previous: [item for item in members if ids.get(item) == previous]
                for previous in sorted(prior - {slug})
            }
        else:
            slug = next(iter(prior), key(name).replace(" ", "-"))
        if not slug:
            continue
        if slug in result or (slug in old and not prior):
            slug += "-" + next(iter(names))
        if slug in result:
            raise ValueError(f"Ambiguous profile {slug}")
        result[slug] = {"names": names, "photo": images.get(person)}
        if redirects:
            result[slug]["redirects"] = redirects
        options = [records[item] for item in names.items() if item in records]
        if options:
            result[slug]["records"] = options
        if aliases[person]:
            result[slug]["aliases"] = aliases[person]
        if "ufc" in names and key(name) in reigns:
            result[slug]["reigns"] = reigns[key(name)]
    linked = {
        tuple(item)
        for person in result.values()
        for item in [*person["names"].items(), *person.get("aliases", [])]
    }
    for (org, name), row in catalog.items():
        if (org, name) in linked or not key(name):
            continue
        slug = ids.get((org, name)) or key(name).replace(" ", "-") + (
            "" if org == "ufc" else "-" + org
        )
        if slug in result or (slug in old and ids.get((org, name)) != slug):
            slug += "-" + org
        if slug in result:
            raise ValueError(f"Ambiguous address {slug}")
        result[slug] = {
            "names": {org: name},
            "photo": row.get("image_url")
            if isinstance(row.get("image_url"), str)
            else None,
        }
        if (org, name) in records:
            result[slug]["records"] = [records[org, name]]
        if org == "ufc" and key(name) in reigns:
            result[slug]["reigns"] = reigns[key(name)]
    with (RAW / "roster_watch.csv").open() as f:
        hall = {r["name"] for r in csv.DictReader(f) if "hof" in r["badges"].split("|")}
    leaders = defaultdict(list)
    with (RAW / "stat_leaders.csv").open() as f:
        for r in csv.DictReader(f):
            if r["rank"] == "1":
                leaders[r["fighter"]].append([r["stat_key"], r["stat"], r["value"]])
    spellings = defaultdict(list)
    with (RAW / "name_aliases.csv").open() as f:
        for row in csv.DictReader(f):
            spellings[row["canonical"]].append(row["alias"])
    for profile in result.values():
        members = [catalog[item] for item in profile["names"].items()]
        nicks = sorted(
            {
                r["nickname"]
                for r in members
                if isinstance(r.get("nickname"), str) and r["nickname"]
            }
        )
        if nicks:
            profile["nick"] = nicks
        for field in ("height_cm", "weight_lbs", "reach_cm"):
            for row in members:
                v = row.get(field)
                if isinstance(v, (float, int)) and 0 < v < 1000:
                    profile[field] = v
                    break
        ufc = profile["names"].get("ufc")
        if ufc in spellings:
            profile["spellings"] = spellings[ufc]
        for original, card_name in PFL_CARD_NAMES.items():
            if profile["names"].get("pfl") == card_name:
                profile.setdefault("spellings", []).append(original)
        if ufc in hall:
            profile["hof"] = True
        if ufc in leaders:
            profile["leaders"] = leaders[ufc]
    # Keep legacy URLs and the original IDs for the next generation.
    verified = json.loads((RAW / "verified_profiles.json").read_text())
    for slug, link in verified.items():
        source = result.get(slug)
        target = result.get(link["target"])
        if not source or not target:
            continue

        def entries(profile):
            return [*profile["names"].items(), *profile.get("aliases", [])]

        def matches(profile, url=link["url"]):
            return any(
                catalog[tuple(pair)].get("profile_url") == url
                for pair in entries(profile)
            )

        # Some UFC entries use the Brazilian ESPN URL. Require both exact
        # provider URLs on reviewed links, including the numeric athlete ID.
        target_matches = matches(target)
        if "ufc_url" in link:
            target_matches = ufc_sources.get(target["names"].get("ufc")) == {link["ufc_url"]}
        if not matches(source) or not target_matches:
            raise ValueError(f"Check changed source ID for {slug}")
        target.setdefault("redirects", {})[slug] = entries(source)
        for org, name in entries(source):
            if org in target["names"]:
                target.setdefault("aliases", []).append([org, name])
            else:
                target["names"][org] = name
                target.setdefault("records", []).extend(
                    r for r in source.get("records", []) if r["source"] == org
                )
        for field in ("nick", "spellings"):
            if source.get(field):
                target[field] = sorted(set(target.get(field, []) + source[field]))
        target["photo"] = target["photo"] or source["photo"]
        del result[slug]
    directory_records.attach(result, RAW)
    pending = OUT.with_suffix(".json.tmp")
    pending.write_text(
        "{\n"
        + ",\n".join(
            json.dumps(slug)
            + ":"
            + json.dumps(row, ensure_ascii=False, separators=(",", ":"))
            for slug, row in sorted(result.items())
        )
        + "\n}\n"
    )
    pending.replace(OUT)
    print(len(result), "profiles")


if __name__ == "__main__":
    generate()
