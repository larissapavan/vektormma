import json

from scripts.universal_profiles import OUT, confirmed, confirmed_published_merge


def test_evidence_required_and_conflicts_block_links():
    event = {("2020-01-01", "x")}
    assert not confirmed("Alex", "", set(), event, None, None, None)
    assert confirmed("Alex", "", event, event, None, None, None)
    assert not confirmed("Alex", "", event, event, None, "1980-11-11", "1981-10-03")
    assert not confirmed("Alex", "https://www.sherdog.com/fighter/Alex-12", event, event, "34", None, None)


def test_published_profiles_can_merge_only_when_they_share_a_verified_sherdog_id():
    ufc, jungle = ("ufc", "Alex Example"), ("jungle-fight", "Alex Example Junior")
    ids = {ufc: "alex-example", jungle: "alex-example-junior-jungle-fight"}
    catalog = {jungle: {"profile_url": "https://www.sherdog.com/fighter/Alex-Example-Junior-12"}}
    prior = set(ids.values())

    assert confirmed_published_merge(prior, [ufc, jungle], ids, catalog, {"alex example": "12"}) == ids[ufc]
    assert confirmed_published_merge(prior, [ufc, jungle], ids, catalog, {"alex example": "34"}) is None
    incomplete = {**ids, ("pfl", "Another athlete"): ids[jungle]}
    assert confirmed_published_merge(prior, [ufc, jungle], incomplete, catalog, {"alex example": "12"}) is None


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


def test_one_spelling_variants_preserve_history_and_original_urls():
    profiles = json.loads(OUT.read_text())
    athlete = profiles["kirill-grishenko-one"]
    assert ["one", "Kiril Grishenko"] in athlete["aliases"]
    assert "kiril-grishenko-one" in athlete["redirects"]
    assert "kiril-grishenko-one" not in profiles
    assert "li-gao-yang-one" in profiles and "liu-mengyang-one" in profiles


def test_one_record_needs_an_unambiguous_mma_history():
    from scripts.universal_profiles import one_mma_names

    assert one_mma_names([
        {"fighter_1": "A", "fighter_2": "B", "discipline": "MMA"},
        {"fighter_1": "C", "fighter_2": "B", "discipline": "Muay Thai"},
        {"fighter_1": "C", "fighter_2": "D", "discipline": ""},
    ]) == {"A"}


def test_one_verified_name_changes_keep_old_links():
    profiles = json.loads(OUT.read_text())
    assert "natalie-hills-one" in profiles["natalie-gonzalez-hills-one"]["redirects"]
    assert "liu-mengyang-one" in profiles and "li-gao-yang-one" in profiles


def test_roman_puga_shared_espn_identity_preserves_old_link_and_photo():
    profiles = json.loads(OUT.read_text())
    person = profiles["roman-puga-ufc"]
    assert "roman-puga" in person["redirects"]
    assert "roman-puga" not in profiles
    assert {"ufc", "bellator", "lfa"} <= set(person["names"])
    assert person["photo"]
