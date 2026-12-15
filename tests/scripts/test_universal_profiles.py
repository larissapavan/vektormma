import json

from scripts.universal_profiles import OUT, confirmed


def test_evidence_required_and_conflicts_block_links():
    event = {("2020-01-01", "x")}
    assert not confirmed("Alex", "", set(), event, None, None, None)
    assert confirmed("Alex", "", event, event, None, None, None)
    assert not confirmed("Alex", "", event, event, None, "1980-11-11", "1981-10-03")
    assert not confirmed("Alex", "https://www.sherdog.com/fighter/Alex-12", event, event, "34", None, None)


def test_unique_members_and_aliases():
    profiles = json.loads(OUT.read_text())
    assert profiles["francis-ngannou"]["names"]["pfl"] == "Francis Ngannou"
    assert profiles["kayla-harrison"]["names"]["ufc"] == "Kayla Harrison"
    assert profiles["cristiane-justino"]["names"]["bellator"] == "Cris Cyborg"
    assert "ufc" not in profiles["aj-mckee"]["names"]
    seen = set()
    for person in profiles.values():
        for entry in [*person["names"].items(), *person.get("aliases", [])]:
            assert tuple(entry) not in seen
            seen.add(tuple(entry))


def test_verified_profiles_keep_old_urls_and_distinguish_namesakes():
    profiles = json.loads(OUT.read_text())
    assert "chidi-njokuani-lfa" in profiles["chidi-njokuani"]["redirects"]
    assert "lfa" in profiles["chidi-njokuani"]["names"]
    assert "nate-williams-lfa" in profiles and "nate-williams-bellator" in profiles
    assert not any(
        slug in profiles for row in profiles.values() for slug in row.get("redirects", {})
    )
