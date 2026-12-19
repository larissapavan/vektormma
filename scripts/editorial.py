"""Maintainer actions. Only change allowlisted CSV fields and keep reversible, source-backed edits."""

import csv
import json
import os
import re
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from scripts.explorer import ORGS, iso

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data/raw"


def require(ok, message):
    if not ok:
        raise ValueError(message)


def single(items):
    require(len(items) == 1, "Registro ausente ou ambíguo. Confira a grafia e a data.")
    return items[0]


def load(path):
    with path.open(encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def history():
    path = RAW / "editorial.json"
    return json.loads(path.read_text()) if path.exists() else []


def edit(params, actor, uid):
    data = {
        k: str(params.get(k, "")).strip()
        for k in (
            "action",
            "org",
            "event",
            "day",
            "athlete",
            "opponent",
            "value",
            "source",
        )
    }
    action, org, event, day, a, b, v, url = data.values()
    log = history()
    require(
        org in ORGS
        and a
        and not any(
            re.search(r"[\x00-\x1f]|^[=+@-]", x) or len(x) > 500 for x in data.values()
        ),
        "Dados inválidos",
    )
    require(not any(e["id"] == uid for e in log), "Operação já processada")
    prefix = "" if org == "ufc" else org + "/"
    tables = {}
    patches = []

    def table(filename):
        if filename not in tables:
            tables[filename] = load(RAW / filename)
        return tables[filename]

    def change(file, old, new):
        if new == old:
            return
        rs = table(file)
        at = rs.index(old) if old else len(rs)
        if old:
            rs.pop(at)
        if new:
            rs.insert(at, new)
        patches.append(dict(file=file, before=old, after=new, index=at))

    def update(file, row, **values):
        change(file, row, {**row, **values})

    def fighter(n):
        return single(
            [
                r
                for r in table(prefix + "fighters.csv")
                if (r.get("name") or (r["first_name"] + " " + r["last_name"]).strip())
                == n
            ]
        )

    if action == "desfazer":
        undone = {r["athlete"] for r in log if r["action"] == "desfazer"}
        target = single(
            [
                r
                for r in log
                if r["id"] == a and a not in undone and r["action"] != "desfazer"
            ]
        )
        for patch in reversed(target["patches"]):
            rs = table(patch["file"])
            after = patch["after"]
            if after:
                require(
                    rs.count(after) == 1,
                    "Registro alterado após a correção. Revise antes de desfazer.",
                )
                rs.remove(after)
            if patch["before"]:
                require(patch["before"] not in rs, "Registro já restaurado")
                rs.insert(patch["index"], patch["before"])
        data["org"] = target["org"]
    else:
        require(
            urlsplit(url).scheme == "https" and urlsplit(url).hostname,
            "Informe a fonte HTTPS",
        )
        if action in ("cancelar", "adicionar", "resultado"):
            require(
                event and b and a != b and "|" not in a + b and date.fromisoformat(day),
                "Informe o evento, data e os dois atletas",
            )
            files = (
                [prefix + "fights.csv"]
                if prefix
                else (
                    ["event_cards.csv"]
                    if action == "resultado"
                    else ["upcoming_events.csv", "manual_fights.csv"]
                )
            )
            cards = [
                (f, r)
                for f in files
                for r in table(f)
                if r["event_name"] == event and iso(r["event_date"]) == day
            ]
            matches = [
                (f, r) for f, r in cards if {r["fighter_1"], r["fighter_2"]} == {a, b}
            ]
            if action == "cancelar":
                require(
                    matches
                    and all(
                        not r.get("winner") and not r.get("method") for _, r in matches
                    ),
                    "Somente lutas agendadas",
                )
                for f, r in matches:
                    change(f, r, None)
            elif action == "adicionar":
                require(
                    cards and not matches and v and day >= date.today().isoformat(),
                    "Confira o evento futuro e a categoria",
                )
                require(
                    not any(
                        {a, b} & {r["fighter_1"], r["fighter_2"]} for _, r in cards
                    ),
                    "Atleta já escalado",
                )
                fighter(a)
                fighter(b)
                f, r = cards[0]
                row = {
                    k: r[k]
                    if k
                    in (
                        "event_name",
                        "event_date",
                        "location",
                        "event_slug",
                        "event_url",
                        "starts_at",
                        "circuit",
                    )
                    else ""
                    for k in r
                }
                row.update(fighter_1=a, fighter_2=b, weight_class=v)
                if prefix:
                    row.update(
                        card_order=str(
                            max(int(o["card_order"] or 0) for _, o in cards) + 1
                        ),
                        fight_url=r["event_url"].split("#")[0] + "#editor-" + uid,
                    )
                    for side, n in enumerate((a, b), 1):
                        row[f"fighter_{side}_url"] = fighter(n)["profile_url"]
                    if "discipline" in row:
                        row["discipline"] = "MMA"
                elif f == "manual_fights.csv":
                    row["note"] = url
                change(f, None, row)
            else:
                f, r = single(matches)
                winner, method, rnd, clock = map(str.strip, v.split("|"))
                require(
                    winner in (a, b)
                    and method
                    and rnd in ("1", "2", "3", "4", "5")
                    and re.fullmatch(r"(?:[0-4]:[0-5]\d|5:00)", clock),
                    "Resultado inválido",
                )
                extra = {"outcome": "win"} if prefix else {}
                update(
                    f,
                    r,
                    winner=winner,
                    method=method,
                    round=rnd,
                    time=clock,
                    method_detail="",
                    **extra,
                )
        elif action in ("cartel", "foto"):
            r = fighter(a)
            f = prefix + "fighters.csv"
            if action == "cartel":
                require(re.fullmatch(r"\d{1,3}-\d{1,3}-\d{1,3}", v), "Use V-D-E")
                scores = dict(zip(("wins", "losses", "draws"), v.split("-")))
                if prefix:
                    scores["career_record"] = v
                update(f, r, **scores)
                if not prefix and r["fighter_url"]:
                    for stats in table("fighter_career_stats.csv"):
                        if stats["fighter_url"] == r["fighter_url"]:
                            update("fighter_career_stats.csv", stats, **scores)
            else:
                require(
                    re.fullmatch(r"/fighter-photos/(?:[a-z0-9-]+/)?[a-z0-9-]+\.webp", v)
                    and (ROOT / "frontend/public" / v[1:]).is_file(),
                    "Use um retrato local existente",
                )
                if prefix:
                    update(f, r, image_url=v)
                else:
                    photo = [x for x in table("fighter_photos.csv") if x["name"] == a]
                    require(photo, "Atleta sem registro de foto")
                    update(
                        "fighter_photos.csv",
                        photo[-1],
                        image_url=v,
                        local_path="frontend/public" + v,
                        source_url=url,
                        source="Vektor MMA",
                        checked=date.today().isoformat(),
                    )
        elif action == "nome":
            require(
                not prefix and a != v and fighter(v), "Informe o nome oficial do UFC"
            )
            f = "name_aliases.csv"
            old = [x for x in table(f) if x["alias"] == a]
            change(
                f, single(old) if old else None, dict(alias=a, canonical=v, note=url)
            )
        elif action in ("ranking", "campeao"):
            f = prefix + "rankings.csv"
            group = [x for x in table(f) if x["category"] == event]
            new = single([x for x in group if x["fighter"] == a])
            rank = "0" if action == "campeao" else v
            require(
                rank.isdigit()
                and rank != new["rank"]
                and new["rank"] != "0"
                and (rank != "0" or action == "campeao"),
                "Posição inválida",
            )
            old = single([x for x in group if x["rank"] == rank])
            for x, y in ((new, old), (old, new)):
                update(
                    f,
                    x,
                    rank=y["rank"],
                    rank_change="",
                    **({"status": y["status"]} if "status" in x else {}),
                )
            if action == "campeao" and not prefix:
                file = "title_reigns.csv"
                reigns = [x for x in table(file) if x["division"] == event]
                prev = single(
                    [
                        x
                        for x in reigns
                        if x["is_current"] == "True"
                        and x["title_type"] == "undisputed"
                        and x["champion"] == old["fighter"]
                    ]
                )
                require(
                    prev["date_won"] < day <= date.today().isoformat(), "Data inválida"
                )
                update(
                    file,
                    prev,
                    is_current="False",
                    end_reason="lost_title_fight",
                    days_held=str(
                        (
                            date.fromisoformat(day)
                            - date.fromisoformat(prev["date_won"])
                        ).days
                    ),
                )
                row = dict.fromkeys(prev, "")
                row.update(
                    division=event,
                    reign_order=str(1 + max(int(x["reign_order"]) for x in reigns)),
                    title_type="undisputed",
                    champion=a,
                    fighter_url=fighter(a)["fighter_url"],
                    date_won=day,
                    date_won_raw=day,
                    is_current="True",
                    defenses_count="0",
                    fighter_reign_index=str(
                        1 + sum(x["champion"] == a for x in reigns)
                    ),
                    event=v,
                )
                change(file, None, row)
        else:
            raise ValueError("Operação inválida")
        require(patches, "Sem alteração")
    for f, rs in tables.items():
        write(f, rs)
    log.append(
        dict(
            **data,
            id=uid,
            actor=actor,
            at=datetime.now(timezone.utc).isoformat(),
            patches=patches,
        )
    )
    (RAW / "editorial.json").write_text(
        json.dumps(log, ensure_ascii=False, indent=2) + "\n"
    )


def write(f, rs):
    path = RAW / f
    original = load(path)
    if original == rs:
        return
    line = "\r\n" if b"\r\n" in path.read_bytes() else "\n"
    staged = path.with_suffix(".csv.tmp")
    with staged.open("w", encoding="utf8", newline="") as out:
        writer = csv.DictWriter(out, fieldnames=list((original or rs)[0]), lineterminator=line)
        writer.writeheader()
        writer.writerows(rs)
    staged.replace(path)


def active():
    log = history()
    undone = {r["athlete"] for r in log if r["action"] == "desfazer"}
    return [r for r in log if r["action"] != "desfazer" and r["id"] not in undone]


def preserve():
    tables = {}
    for entry in active():
        for patch in entry["patches"]:
            f = patch["file"]
            if f not in tables:
                tables[f] = load(RAW / f)
            rs = tables[f]
            before, after = patch["before"], patch["after"]
            if after in rs:
                continue
            if before in rs:
                i = rs.index(before)
                if after:
                    rs[i] = after
                else:
                    rs.pop(i)
            elif entry["action"] == "cancelar":
                rs[:] = [
                    r
                    for r in rs
                    if not (
                        iso(r["event_date"]) == entry["day"]
                        and {r["fighter_1"], r["fighter_2"]}
                        == {entry["athlete"], entry["opponent"]}
                        and not r.get("winner")
                        and not r.get("method")
                    )
                ]
            elif (
                entry["action"] == "adicionar"
                and entry["day"] >= date.today().isoformat()
            ):
                if not any(
                    iso(r["event_date"]) == entry["day"]
                    and {r["fighter_1"], r["fighter_2"]}
                    & {entry["athlete"], entry["opponent"]}
                    for r in rs
                ):
                    rs.append(after)
            elif after and before:
                print(
                    f"::warning::Revisar correção editorial {entry['id']}: a fonte mudou"
                )
    for f, rs in tables.items():
        write(f, rs)


if __name__ == "__main__":
    edit(
        json.loads(os.environ["EDITORIAL_INPUT"]),
        os.environ["GITHUB_ACTOR"],
        os.environ["GITHUB_RUN_ID"],
    )
    from scripts import build_seo_athletes, build_upcoming_picks

    build_seo_athletes.main()
    build_upcoming_picks.main()
