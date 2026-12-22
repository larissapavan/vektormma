from datetime import date

from PIL import Image

from scripts import validate_data


def test_read_rows_parses_quoted_fields():
    rows = validate_data.read_rows('a,b\n"x, y",z\n')
    assert rows == [["a", "b"], ["x, y", "z"]]


def test_published_results_are_checked_even_when_the_csv_row_count_is_unchanged():
    header = "event_name,event_date,event_slug,fight_url,fighter_1,fighter_2,winner,outcome,method,discipline\n"
    old = header + "ONE 2,2026-11-08,one-2,/a,A One,B Two,,no_contest,NC,Muay Thai\n"
    pending = header + "ONE 2,2026-11-08,one-2,/a,B Two,A One,,,,Muay Thai\n"
    unrelated = header + "ONE 3,2026-11-10,one-3,/b,D One,C Two,D One,win,DEC,MMA\n"
    corrected = header + "ONE 2,2026-11-08,one-2,/c,B Two,A One,B Two,win,DEC,Muay Thai\n"
    another_discipline = corrected.replace("Muay Thai", "Kickboxing")
    label = "one/fights.csv"

    for new in (pending, unrelated, another_discipline):
        assert validate_data.published_results_problems(label, old, new) == [
            "one/fights.csv: 1 published results disappeared or became pending (e.g. ONE 2)",
        ]
    assert validate_data.published_results_problems(label, old, corrected) == []


def test_validate_flags_missing_files(tmp_path, monkeypatch):
    monkeypatch.setattr(validate_data, "RAW_DIR", tmp_path)
    problems = validate_data.validate()
    assert any("events.csv: file is missing" in p for p in problems)


def write(path, text):
    path.write_text(text, encoding="utf-8")


def test_champion_mismatch_names_the_division_where_rankings_and_reigns_disagree(tmp_path, monkeypatch):
    monkeypatch.setattr(validate_data, "RAW_DIR", tmp_path)
    write(
        tmp_path / "rankings.csv",
        "category,is_p4p,rank,fighter,rank_change,athlete_url\n"
        "Flyweight,False,0,New Champ,,/a\n"
        "Bantamweight,False,0,Peter O'Malley,,/b\n"
        "Bantamweight,False,1,Someone Else,,/c\n"
        "Pound-for-Pound (Men's),True,0,Whoever,,/d\n",
    )
    write(
        tmp_path / "title_reigns.csv",
        "division,title_type,champion,is_current\n"
        "Flyweight,undisputed,Old Champ,True\n"
        "Bantamweight,undisputed,Peter O'Malley,True\n"
        "Bantamweight,interim,Interim Guy,True\n",
    )

    notes = validate_data.champion_mismatches()
    assert notes == ["Flyweight: rankings say New Champ, title_reigns.csv says Old Champ"]


def test_champion_mismatch_ignores_spelling_and_a_missing_file(tmp_path, monkeypatch):
    monkeypatch.setattr(validate_data, "RAW_DIR", tmp_path)
    assert validate_data.champion_mismatches() == []  # nothing to compare

    write(tmp_path / "rankings.csv", "category,is_p4p,rank,fighter,rank_change,athlete_url\nFlyweight,False,0,Joshua  Van,,/a\n")
    write(tmp_path / "title_reigns.csv", "division,title_type,champion,is_current\nFlyweight,undisputed,joshua van,True\n")
    assert validate_data.champion_mismatches() == []


RANK_HEADER = "category,is_p4p,rank,fighter,rank_change,athlete_url\n"
UPCOMING_HEADER = "event_name,event_date,location,event_url,fight_url,fighter_1,fighter_2,winner,weight_class,method,method_detail,round,time\n"


def test_rankings_allow_a_tie_but_flag_a_repeated_fighter_and_a_bad_rank(tmp_path, monkeypatch):
    monkeypatch.setattr(validate_data, "RAW_DIR", tmp_path)
    write(tmp_path / "rankings.csv", RANK_HEADER + "Flyweight,False,6,A One,,/a\nFlyweight,False,6,B Two,,/b\nFlyweight,False,8,C Three,,/c\n")
    assert validate_data.rankings_structure_problems() == []

    write(tmp_path / "rankings.csv", RANK_HEADER + "Flyweight,False,1,A One,,/a\nFlyweight,False,2,a one,,/a\nFlyweight,False,16,C Three,,/c\n")
    problems = validate_data.rankings_structure_problems()
    assert any("same fighter twice" in p for p in problems)
    assert any("outside 0-15" in p for p in problems)


def test_pound_for_pound_must_not_have_a_champion_row(tmp_path, monkeypatch):
    monkeypatch.setattr(validate_data, "RAW_DIR", tmp_path)
    write(tmp_path / "rankings.csv", RANK_HEADER + "Pound-for-Pound (Men's),True,0,A One,,/a\n")
    assert any("pound-for-pound" in p for p in validate_data.rankings_structure_problems())


def test_upcoming_flags_a_half_bout_a_self_fight_and_a_double_booking(tmp_path, monkeypatch):
    monkeypatch.setattr(validate_data, "RAW_DIR", tmp_path)
    head = "UFC 1,\"January 01, 2030\",Here,,,"
    write(
        tmp_path / "upcoming_events.csv",
        UPCOMING_HEADER + f"{head}A One,B Two,,,,,,\n{head}A One,C Three,,,,,,\n{head}D Four,D Four,,,,,,\n{head}E Five,,,,,,,\nUFC 2,\"January 08, 2030\",Here,,,,,,,,,,\n",
    )
    problems = validate_data.upcoming_structure_problems()
    assert any("booked more than once" in p for p in problems)
    assert any("against themself" in p for p in problems)
    assert any("missing a fighter" in p for p in problems)
    assert not any("UFC 2" in p for p in problems)  # an event with no bouts yet is fine


def test_non_numeric_records_are_flagged(tmp_path, monkeypatch):
    monkeypatch.setattr(validate_data, "RAW_DIR", tmp_path)
    write(tmp_path / "fighters.csv", "first_name,last_name,wins,losses,draws\nA,One,5,2,0\nB,Two,x,1,0\n")
    assert validate_data.fighter_record_problems() == ["fighters.csv: 1 fighters have a non-numeric record (first: B Two)"]


def test_unmatched_names_use_aliases_and_stale_cards_are_listed(tmp_path, monkeypatch):
    from datetime import date

    monkeypatch.setattr(validate_data, "RAW_DIR", tmp_path)
    write(tmp_path / "fighters.csv", "first_name,last_name,wins,losses,draws\nJose,Delano,5,2,0\nA,One,1,0,0\n")
    write(tmp_path / "name_aliases.csv", "alias,canonical,note\nJose Mauro Delano,Jose Delano,x\n")
    write(tmp_path / "rankings.csv", RANK_HEADER + "Flyweight,False,1,A One,,/a\nFlyweight,False,2,Ghost Fighter,,/g\n")
    write(
        tmp_path / "upcoming_events.csv",
        UPCOMING_HEADER + "UFC 1,\"January 01, 2030\",Here,,,Jose Mauro Delano,A One,,,,,,\nUFC Old,\"January 01, 2020\",Here,,,A One,B Two,,,,,,\n",
    )
    names = validate_data.unmatched_names()
    assert any("Ghost Fighter" in n for n in names) and any("B Two" in n for n in names)
    assert not any("Delano" in n for n in names)
    assert validate_data.stale_upcoming(today=date(2026, 10, 20)) == ["UFC Old (January 01, 2020) is still listed as upcoming"]


def test_validate_reports_structure_problems(tmp_path, monkeypatch):
    monkeypatch.setattr(validate_data, "RAW_DIR", tmp_path)
    write(tmp_path / "rankings.csv", RANK_HEADER + "Flyweight,False,1,A One,,/a\nFlyweight,False,2,A One,,/a\n")
    assert any("same fighter twice" in p for p in validate_data.validate())


def test_a_photo_listed_in_the_manifest_must_exist_on_disk(tmp_path, monkeypatch):
    monkeypatch.setattr(validate_data, "RAW_DIR", tmp_path)
    present = tmp_path / "a.webp"
    present.write_bytes(b"x")
    header = "name,kind,source,source_url,image_url,local_path,checked\n"
    write(tmp_path / "fighter_photos.csv", header + f"A One,espn,ESPN,,,{present},2026-10-20\nB Two,espn,ESPN,,,,2026-10-20\n")
    assert validate_data.photo_manifest_problems() == []  # a row with no photo is fine

    write(tmp_path / "fighter_photos.csv", header + f"A One,espn,ESPN,,,{present},2026-10-20\nGhost,espn,ESPN,,,{tmp_path / 'gone.webp'},2026-10-20\n")
    assert validate_data.photo_manifest_problems() == ["fighter_photos.csv: 1 listed photos are missing on disk (first: Ghost)"]


def test_a_photo_that_shrinks_to_a_thumbnail_is_flagged_but_ordinary_small_photos_are_not(tmp_path):
    big = tmp_path / "champion.webp"
    big.write_bytes(b"x" * 4_000)  # was 60 KB in git
    fine = tmp_path / "fine.webp"
    fine.write_bytes(b"x" * 30_000)  # was 60 KB: smaller, but not a collapse
    tiny_before = tmp_path / "small.webp"
    tiny_before.write_bytes(b"x" * 1_000)  # was 8 KB: too small to matter
    gone = tmp_path / "gone.webp"  # deleted photos are the manifest check's business
    committed = {big.as_posix(): 60_000, fine.as_posix(): 60_000, tiny_before.as_posix(): 8_000, gone.as_posix(): 60_000}
    assert validate_data.photo_shrink_problems(tmp_path, committed) == ["fighter-photos: 1 photos shrank to under 30% of the committed size (first: champion.webp (60 KB -> 4 KB))"]
    assert validate_data.photo_shrink_problems(tmp_path, {}) == []


def test_a_smaller_file_that_is_still_a_whole_photo_is_not_flagged(tmp_path):
    """A new belt photo comes from ufc.com at 520 px in about 13 KB; the one it replaces may be a larger file."""
    photo, thumbnail = tmp_path / "photo.webp", tmp_path / "thumbnail.webp"
    Image.new("RGB", (520, 325)).save(photo)
    Image.new("RGB", (208, 130)).save(thumbnail)
    committed = {photo.as_posix(): 60_000, thumbnail.as_posix(): 60_000}
    problems = validate_data.photo_shrink_problems(tmp_path, committed)
    assert len(problems) == 1 and "1 photos shrank" in problems[0] and "thumbnail.webp" in problems[0]


def test_github_shows_each_problem_and_says_how_many_it_left_out(monkeypatch, capsys):
    assert validate_data.annotations(["rankings.csv: 30% gone"]) == ["::error title=Invalid data::rankings.csv: 30%25 gone"]
    many = validate_data.annotations([f"problem {n}" for n in range(12)])
    assert len(many) == validate_data.MAX_ANNOTATIONS and many[-1].endswith("and 4 more, in the log")

    monkeypatch.setattr(validate_data, "validate", lambda: ["broken"])
    monkeypatch.setattr(validate_data, "warnings", lambda: [])
    monkeypatch.delenv("GITHUB_ACTIONS", raising=False)
    assert validate_data.main() == 1
    assert "::error" not in capsys.readouterr().out
    monkeypatch.setenv("GITHUB_ACTIONS", "true")
    assert validate_data.main() == 1
    assert "::error title=Invalid data::broken" in capsys.readouterr().out


STATS_HEADER = "fight_url,event_date,fighter,opponent,espn_event_id,espn_competition_id,espn_athlete_id,sig_landed,sig_attempted,td_landed,td_attempted\n"


def test_fight_statistics_must_be_two_sensible_rows_per_fight(tmp_path, monkeypatch):
    monkeypatch.setattr(validate_data, "RAW_DIR", tmp_path)
    write(tmp_path / "event_cards.csv", "fight_url,fighter_1,fighter_2\nu1,Ann One,Bea Two\nu2,Cat Three,Dee Four\n")
    write(tmp_path / "fight_stats.csv", STATS_HEADER + "u1,d,Ann One,Bea Two,1,1,1,20,50,1,3\nu1,d,Bea Two,Ann One,1,1,2,10,40,0,2\n")
    assert validate_data.fight_stats_problems() == []

    write(
        tmp_path / "fight_stats.csv",
        STATS_HEADER
        + "u1,d,Ann One,Bea Two,1,1,1,20,50,1,3\n"  # only one side of u1
        + "u2,d,Cat Three,Dee Four,1,1,1,60,50,0,0\nu2,d,Dee Four,Cat Three,1,1,2,45,40,0,0\n"  # more landed than attempted, on both sides
        + "ghost,d,Eve Five,Fay Six,1,1,1,1,2,0,0\nghost,d,Fay Six,Eve Five,1,1,2,1,2,0,0\n",  # not in event_cards.csv
    )
    problems = validate_data.fight_stats_problems()
    assert any("ESPN competition 1 assigned to multiple fights" in p for p in problems)
    assert any("u1 has 1 rows" in p for p in problems)
    assert any("more landed than attempted" in p for p in problems)
    assert any("ghost is not a fight" in p for p in problems)


def test_no_statistics_file_is_not_a_problem(tmp_path, monkeypatch):
    monkeypatch.setattr(validate_data, "RAW_DIR", tmp_path)
    assert validate_data.fight_stats_problems() == []


def test_a_handful_of_odd_rows_from_the_source_do_not_block_the_update_but_a_pattern_does(tmp_path, monkeypatch):
    monkeypatch.setattr(validate_data, "RAW_DIR", tmp_path)
    good = [f"u{i},d,A{i} X,B{i} Y,1,{i+2},1,20,50,1,3\nu{i},d,B{i} Y,A{i} X,1,{i+2},2,10,40,0,2\n" for i in range(600)]
    odd = "uodd,d,Odd One,Odd Two,1,1,1,13,0,0,0\nuodd,d,Odd Two,Odd One,1,1,2,10,40,0,2\n"  # landed but none attempted
    write(tmp_path / "fight_stats.csv", STATS_HEADER + "".join(good) + odd)
    assert validate_data.fight_stats_problems() == []  # one odd row in 1,200

    many = [f"v{i},d,C{i} X,D{i} Y,1,{i+602},1,13,0,0,0\nv{i},d,D{i} Y,C{i} X,1,{i+602},2,10,40,0,2\n" for i in range(30)]
    write(tmp_path / "fight_stats.csv", STATS_HEADER + "".join(good) + "".join(many))
    assert any("more landed than attempted" in p for p in validate_data.fight_stats_problems())


def test_gym_rosters_must_belong_to_a_listed_gym(tmp_path, monkeypatch):
    monkeypatch.setattr(validate_data, "RAW_DIR", tmp_path)
    assert validate_data.gym_problems() == []  # no gym files yet

    write(tmp_path / "gyms.csv", "slug,name,url,fighters_count,checked\nok,Fine Gym,u,2,2026-10-01\nnoname, ,u,1,2026-10-01\n")
    write(
        tmp_path / "gym_fighters.csv",
        "gym_slug,fighter,fighter_slug,nickname,division,country_code,record\nok,A,a,,,,1-0-0\nghost,B,b,,,,1-0-0\n",
    )
    problems = validate_data.gym_problems()
    assert any("has no name (noname)" in problem for problem in problems)
    assert any("1 gyms are not in gyms.csv (first: ghost)" in problem for problem in problems)


def org_header_problems(tmp_path, monkeypatch, old, new, name="fights.csv"):
    """org_problems for the "one" folder whose committed `name` had the header `old` and whose working copy has `new`."""
    monkeypatch.setattr(validate_data, "RAW_DIR", tmp_path)
    monkeypatch.setattr(validate_data, "ORG_DIRS", ["one"])
    monkeypatch.setattr(validate_data, "ORG_MIN_ROWS", {"one": {file: 0 for file in validate_data.ORG_FILES}})
    monkeypatch.setattr(validate_data, "org_fight_problems", lambda org: [])
    folder = tmp_path / "one"
    folder.mkdir(exist_ok=True)
    for file in validate_data.ORG_FILES:
        write(folder / file, f"{new if file == name else 'a,b'}\n1,2\n")
    monkeypatch.setattr(validate_data, "committed_text", lambda path: f"{old if path.name == name else 'a,b'}\n1,2\n")
    return [problem for problem in validate_data.org_problems() if "header changed" in problem]


def test_the_discipline_column_added_to_the_one_fights_file_is_not_a_header_change(tmp_path, monkeypatch):
    assert org_header_problems(tmp_path, monkeypatch, "a,b", "a,b,discipline") == []


def test_the_agenda_column_is_accepted_only_on_its_source_files():
    for path in ("upcoming_events.csv", "pfl/fights.csv", "one/fights.csv"):
        old = ["event_name", "event_date"]
        if path.startswith("one/"):
            old.append("discipline")
        new = [*old, "starts_at"]
        assert validate_data.valid_header(path, old, new)
        assert not validate_data.valid_header(path, new, old)
    assert not validate_data.valid_header("ksw/fights.csv", ["event_name"], ["event_name", "starts_at"])


def test_any_other_header_change_is_still_flagged(tmp_path, monkeypatch):
    assert org_header_problems(tmp_path, monkeypatch, "a,b", "a,c")  # a renamed column
    assert org_header_problems(tmp_path, monkeypatch, "a,b", "discipline,a,b")  # the column is allowed only at the end
    assert org_header_problems(tmp_path, monkeypatch, "a,b", "a,b,discipline", name="fighters.csv")  # and only in the ONE fights file
    assert org_header_problems(tmp_path, monkeypatch, "a,b", "a,b,other")


LOG_HEADER = "fight_key,event_name,event_date,fighter_1,fighter_2,prob_fighter_1,predicted_winner,confidence,logged_at,winner,correct,resolved_at,model\n"


def pick(key, day, logged_at="2026-11-01", predicted="A", correct=""):
    return f"{key},UFC,{day},A,B,0.6,{predicted},0.6,{logged_at},,{correct},,prefight\n"


def test_a_pick_saved_on_the_day_of_the_fight_or_later_is_flagged(tmp_path, monkeypatch):
    monkeypatch.setattr(validate_data, "RAW_DIR", tmp_path)
    write(tmp_path / "prediction_log.csv", LOG_HEADER + pick("ok", "2026-11-07") + pick("late", "2026-11-07", logged_at="2026-11-07"))
    [problem] = validate_data.prediction_log_problems(committed="")
    assert "1 picks were saved on the day of the fight or later (first: late)" in problem


def test_a_saved_pick_may_not_disappear_or_change_after_its_fight(tmp_path, monkeypatch):
    monkeypatch.setattr(validate_data, "RAW_DIR", tmp_path)
    before = LOG_HEADER + pick("gone", "2026-11-07") + pick("over", "2026-11-07") + pick("to-come", "2026-12-07") + pick("settled", "2026-11-07")
    write(
        tmp_path / "prediction_log.csv",
        LOG_HEADER + pick("over", "2026-11-07", predicted="B") + pick("to-come", "2026-12-07", predicted="B") + pick("settled", "2026-11-07", correct="True"),
    )
    problems = validate_data.prediction_log_problems(today=date(2026, 11, 20), committed=before)
    assert [problem.split("the saved pick ")[1] for problem in problems] == ["gone is gone", "over was changed after its fight"]


def test_the_track_record_of_the_repository_keeps_its_promise():
    assert validate_data.prediction_log_problems() == []


def test_two_days_under_one_event_slug_are_flagged(tmp_path, monkeypatch):
    monkeypatch.setattr(validate_data, "RAW_DIR", tmp_path)
    (tmp_path / "one").mkdir()
    write(tmp_path / "one" / "fights.csv", "event_slug,event_date\none-173,2025-11-16\none-174,2026-04-03\none-174,2026-12-12\n")
    assert validate_data.org_event_problems("one") == ["one/fights.csv: the event one-174 has bouts on 2026-04-03 and 2026-12-12"]


def test_no_organization_of_the_repository_has_two_days_under_one_slug():
    assert [problem for org in validate_data.ORG_DIRS for problem in validate_data.org_event_problems(org)] == []


def test_reviewed_lfa_alias_requires_both_copies_and_same_result():
    header = "event_name,event_slug,event_date,fighter_1,fighter_2,winner,method,round,time\n"
    espn = "LFA 80,lfa-401188573,2020-01-17,Steve Garcia,Chepe Mariscal,Steve Garcia,KO/TKO,2,2:27\n"
    other = espn.replace("Chepe", "Jose")
    check = validate_data.published_results_problems
    old = header + other + espn
    assert not check("lfa/fights.csv", old, header + espn)
    assert check("lfa/fights.csv", old, header)
    assert check("lfa/fights.csv", header + other, header + espn)
    assert check("lfa/fights.csv", old, header + espn.replace("2:27", "2:28"))
    assert check("lfa/fights.csv", old, header + espn.replace("Steve Garcia,KO", "Chepe Mariscal,KO"))
