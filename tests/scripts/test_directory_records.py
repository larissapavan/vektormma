from collections import defaultdict
from datetime import date

import pytest

from scripts.directory_records import identity, populate, queue, verified

URL = "https://www.sherdog.com/fighter/Ana-Test-321"
TODAY = "2026-12-21"
HISTORY = {("2026-12-19", "jane doe"): ("flyweight", "win")}


def page():
    rows = "".join(
        f"<tr><td>{result}</td><td><a>Jane Doe</a></td><td><a>Jungle Fight 159</a>"
        f'<span class="sub_line">Dec/{day}/2026</span></td><td><b>Decision</b></td><td>3</td><td>5:00</td></tr>'
        for result, day in (("win", 19), ("loss", 12), ("nc", 5), ("draw", 1))
    )
    return f"""<meta property="og:url" content="{URL}"><span class="fn">Ana Test</span>
    <a href="/stats/fightfinder?weightclass=Flyweight">Flyweight</a>
    <div class="winloses win"><span>1</span></div><div class="winloses lose"><span>1</span></div>
    <h2>Fight History - Pro</h2><div class="module fight_history"><table>{rows}</table></div>
    <h2>Fight History - Amateur</h2><div class="module fight_history"><table>{rows}</table></div>"""


def test_totals_and_identity_binding():
    record = verified(page(), URL, ["Ana Test"], HISTORY, True, None, TODAY)
    assert record == dict(
        wins=1, losses=1, draws=1, nc=1, checked=TODAY, url=URL, source="sherdog"
    )
    person = {"names": {"lfa": "Ana Test"}}
    state = {"ana": dict(record=record, members=identity(person))}
    other = {"names": {"lfa": "Ana Other"}}
    populate({"ana": other}, state)
    assert "records" not in other
    populate({"ana": person}, state)
    assert person["records"] == [record]
    assert not verified(page(), URL, ["Ana Test"], HISTORY, False, None, TODAY)
    assert not verified(
        page(), URL, ["Ana Test"], HISTORY, True, dict(record, wins=2), TODAY
    )


@pytest.mark.parametrize(
    "old,new",
    [
        ("Flyweight", "Heavyweight"),
        ("Jane Doe", "Jane Other"),
        ("Dec/19", "Dec/15"),
        ("Ana Test", "Other Person"),
        ("321", "322"),
        (">nc<", ">unknown<"),
        (">1<", ">3<"),
    ],
)
def test_rejects_wrong_identity_or_incomplete_page(old, new):
    assert not verified(
        page().replace(old, new), URL, ["Ana Test"], HISTORY, True, None, TODAY
    )


def test_scheduled_first_and_cooldown():
    directory = {
        k: {"names": {"one": k}} for k in ["older", "next", "ambiguous", "retry"]
    }
    state = {
        "retry": {
            "members": identity(directory["retry"]),
            "attempt": TODAY,
            "reason": "unverified",
        }
    }
    result = queue(
        directory,
        state,
        {k: HISTORY for k in directory},
        {"next": "2026-12-31"},
        defaultdict(lambda: {URL}),
        {"ambiguous"},
        date.fromisoformat(TODAY),
    )
    assert result == ["next", "older"]
