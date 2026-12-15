"""Read-only second opinion on non-UFC records and outstanding bouts.

This produces evidence for review, never identity links or official results.
"""
import json
import os
import re
import time
import unicodedata
from datetime import date
from pathlib import Path
from urllib.parse import urlencode, urljoin
from urllib.robotparser import RobotFileParser

import requests
from bs4 import BeautifulSoup

from scripts.mma_updates import PUBLIC, RAW, SOURCES, day, rows

BASE = "https://www.tapology.com"
AGENT = "VektorMMA/1.0 (+https://www.vektormma.com)"
PROFILE = re.compile(r"/fightcenter/fighters/\d+(?:-[\w-]+)?/?$")
RECORD = re.compile(r"(?:Pro(?:fessional)?\s+)?MMA Record\s*:?\s*(\d+)\s*[-–]\s*(\d+)\s*[-–]\s*(\d+)(?:[\s,(]+(\d+)\s*NC)?", re.I)


def key(name):
    return "".join(c for c in unicodedata.normalize("NFKD", name.lower()) if c.isalnum())


def candidate(html, name):
    links = {a["href"] for a in BeautifulSoup(html, "html.parser").select("a[href]")
             if PROFILE.fullmatch(a["href"]) and key(a.get_text(" ", strip=True)) == key(name)}
    return links.pop() if len(links) == 1 else None


def evidence(html, name, opponent, when):
    soup = BeautifulSoup(html, "html.parser")
    title = soup.find("h1")
    if not title or key(name) != key(re.sub(r'["“].*?["”]', '', title.get_text(" ", strip=True))):
        return {}
    day = date.fromisoformat(when)
    dates = (when, day.strftime("%Y.%m.%d"), day.strftime("%Y/%m/%d"), day.strftime("%b %d, %Y"))
    for link in soup.select("a[href]"):
        if not PROFILE.fullmatch(link["href"]) or key(link.get_text(strip=True)) != key(opponent):
            continue
        for parent in link.parents:
            text = " ".join(parent.stripped_strings)
            if len(text) > 500 or parent.name in {"body", "html"}:
                break
            if any(d in text for d in dates):
                result = {"bout": text}
                record = RECORD.search(" ".join(soup.stripped_strings))
                if record:
                    result["record"] = [int(n or 0) for n in record.groups()]
                return result
    return {}


class Client:
    def __init__(self):
        self.rules = RobotFileParser()
        self.rules.parse(self.request("/robots.txt").splitlines())
        self.delay = max(5, self.rules.crawl_delay(AGENT) or 0)

    def request(self, path):
        response = requests.get(BASE + path, headers={"User-Agent": AGENT}, timeout=15, allow_redirects=False)
        if response.status_code != 200:
            raise RuntimeError(f"Tapology HTTP {response.status_code}")
        return response.text

    def get(self, path):
        if not self.rules.can_fetch(AGENT, BASE + path):
            raise RuntimeError("Tapology robots.txt disallows this lookup")
        time.sleep(self.delay)
        return self.request(path)


def queue(report, today, directory):
    jobs = {}
    for missing in report["missing_results"]:
        org, when, a, b = missing.split("|", 3)
        if org != "ufc":
            jobs[org, when, a, b] = "missing"
    conflicts = {(org, name) for slug in report.get("record_conflicts", [])
                 for org, name in directory.get(slug, {}).get("names", {}).items()}
    latest = {}
    for org in SOURCES:
        if org == "ufc":
            continue
        for fight in rows(RAW / org / "fights.csv"):
            when = day(fight["event_date"])
            bout = (org, when, fight["fighter_1"], fight["fighter_2"])
            if (fight.get("discipline") or "MMA").lower() != "mma":
                jobs.pop(bout, None)
                jobs.pop((org, when, bout[3], bout[2]), None)
                continue
            if not when or not fight["method"] or not all(bout):
                continue
            for name in bout[2:]:
                if (org, name) in conflicts and when <= today.isoformat():
                    latest[org, name] = max(bout, latest.get((org, name), bout))
            if 0 <= (today - date.fromisoformat(when)).days <= 7:
                jobs[org, when, fight["fighter_1"], fight["fighter_2"]] = "recent"
    for bout in latest.values():
        jobs.setdefault(bout, "conflict")
    return sorted(jobs)


def review(report, today, client_factory=Client):
    directory = json.loads((PUBLIC / "profiles.json").read_text())
    jobs = queue(report, today, directory)
    result = {"queued": len(jobs), "checks": []}
    if not jobs:
        return result
    lookup = {}
    for slug, person in directory.items():
        for org, name in person["names"].items():
            lookup.setdefault((org, name), []).append(slug)
    try:
        client = client_factory()
        # Rotate a bounded daily batch so a persistent gap cannot starve other cards.
        start = (today.toordinal() * 4) % len(jobs)
        for org, when, a, b in (jobs[start:] + jobs[:start])[:min(4, len(jobs))]:
            for name, other in [(a, b), (b, a)]:
                query = "/search?" + urlencode({"term": name, "model[fighters]": 1})
                check = {"org": org, "name": name, "opponent": other, "date": when,
                         "url": BASE + query, "status": "unconfirmed"}
                result["checks"].append(check)
                ids = lookup.get((org, name), [])
                if len(ids) != 1:
                    continue
                path = candidate(client.get(query), name)
                if not path:
                    continue
                check["url"] = urljoin(BASE, path)
                proof = evidence(client.get(path), name, other, when)
                if proof:
                    check.update(proof, status="bout_found")
                if "record" in proof:
                    source = directory[ids[0]].get("records", [])
                    records = {r["source"]: [r[k] for k in ("wins", "losses", "draws", "nc")] for r in source}
                    check["stored"] = records
                    check["status"] = "agrees" if records and all(v == proof["record"] for v in records.values()) else "review"
    except (requests.RequestException, RuntimeError) as exc:
        result["unavailable"] = str(exc) if isinstance(exc, RuntimeError) else type(exc).__name__
    return result


if __name__ == "__main__":
    path = Path(os.environ["RUNNER_TEMP"]) / "mma-review.json"
    report = json.loads(path.read_text())
    report["tapology"] = data = review(report, date.today())
    path.write_text(json.dumps(report, ensure_ascii=False, indent=2))
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as out:
            print(f"- Tapology: {data['queued']} bouts queued, {len(data['checks'])} profile checks attempted.", file=out)
            if data.get("unavailable"):
                print("- Tapology unavailable. Stored results remain unchanged.", file=out)
    if data.get("unavailable") or any(x["status"] != "agrees" for x in data["checks"]):
        print("::warning::Tapology needs review. See mma-review.json")
