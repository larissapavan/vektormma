import pandas as pd

from scripts.card_profiles import reconcile
from scripts.temporal_lab import windows


def test_temporal_windows_never_split_an_event():
    dates = pd.date_range("2020-01-01", periods=40).repeat(3)
    a, b = windows(pd.DataFrame({"date": dates}))
    for train, calibration, test in (a, b):
        assert train.date.max() < calibration.date.min()
        assert calibration.date.max() < test.date.min()
    assert a[2].date.max() < b[2].date.min()


def test_seeded_profiles_do_not_inherit_another_athletes_record(tmp_path):
    folder = tmp_path / "one"
    folder.mkdir()
    target = folder / "fighters.csv"
    target.write_text("name,profile_url,slug,circuit,wins\nA,https://onefc.com/athletes/a,a,ONE,6\n")
    (folder / "fights.csv").write_text(
        "fighter_1,fighter_2,fighter_1_url,fighter_2_url,circuit\n"
        "B,C,https://onefc.com/athletes/b,https://onefc.com/athletes/a,ONE\n"
    )
    reconcile(folder)
    reconcile(folder)
    assert target.read_text().splitlines()[2:] == ["B,https://onefc.com/athletes/b,b,ONE,"]
