"""Rolling challenger evaluation. No writes to live model files."""

import json

import numpy as np
from sklearn.inspection import permutation_importance
from sklearn.metrics import log_loss

from src.ufc_predictor.prefight import FEATURE_COLUMNS, build_from_repository, calibrate
from src.ufc_predictor.train_prefight import (
    fit,
    fit_temperature,
    hgb_pipeline,
    metrics,
    symmetric_probability,
)


def windows(frame):
    for start, stop in ((0.8, 0.9), (0.9, 1.0)):
        days = frame.date
        lower, split, upper = days.quantile([start - 0.1, start, stop])
        yield (
            frame[days < lower],
            frame[(days >= lower) & (days < split)],
            frame[(days >= split) & ((days < upper) if stop < 1 else (days <= upper))],
        )


def candidates():
    from catboost import CatBoostClassifier
    from lightgbm import LGBMClassifier
    from xgboost import XGBClassifier

    options = dict(
        n_estimators=100, max_depth=4, learning_rate=0.05, random_state=42, n_jobs=1
    )
    return {
        "HistGradientBoosting": hgb_pipeline(4, 0.05, 100, 1.0),
        "XGBoost": XGBClassifier(**options),
        "LightGBM": LGBMClassifier(**options, verbosity=-1),
        "CatBoost": CatBoostClassifier(
            iterations=100,
            depth=4,
            learning_rate=0.05,
            random_seed=42,
            allow_writing_files=False,
            thread_count=1,
            verbose=False,
        ),
    }


def evaluate():
    frame, fights, _ = build_from_repository()
    methods = {f.fight_url: f.method for f in fights}
    output = []
    for train, calibration, test in windows(frame):
        result = dict(
            start=str(test.date.min().date()),
            end=str(test.date.max().date()),
            n=len(test),
        )
        scores = {}
        for name, model in candidates().items():
            fit(model, train)
            temp = fit_temperature(
                symmetric_probability(model, calibration), calibration.y.to_numpy()
            )
            p = calibrate(symmetric_probability(model, test), temp)
            values = metrics(p, test.y.to_numpy())
            confident = np.maximum(p, 1 - p) >= 0.75
            values["confident"] = int(confident.sum())
            values["misses"] = int((confident & ((p >= 0.5) != test.y)).sum())
            if name == "HistGradientBoosting":
                imp = permutation_importance(
                    model,
                    test[FEATURE_COLUMNS],
                    test.y,
                    scoring="neg_log_loss",
                    random_state=42,
                    n_repeats=3,
                )
                result["features"] = [
                    FEATURE_COLUMNS[j] for j in np.argsort(-imp.importances_mean)[:5]
                ]
            scores[name] = {k: round(float(v), 5) for k, v in values.items()}
        result["models"] = scores

        def labels(df):
            raw = df.fight_url.map(methods).str.upper()
            return np.select(
                [
                    raw.str.startswith(("KO", "TKO")),
                    raw.str.startswith("SUB"),
                    raw.str.startswith(("DEC", "U-DEC", "S-DEC", "M-DEC")),
                ],
                [0, 1, 2],
                default=-1,
            )

        x, y = labels(train), labels(test)
        good = x >= 0
        valid = y >= 0
        model = hgb_pipeline(4, 0.05, 100, 1)
        model.fit(train[good][FEATURE_COLUMNS].abs(), x[good])
        prob = model.predict_proba(test[valid][FEATURE_COLUMNS].abs())
        baseline = np.tile(np.bincount(x[good]) / good.sum(), (valid.sum(), 1))
        result["method"] = dict(
            n=int(valid.sum()),
            loss=round(log_loss(y[valid], prob), 5),
            prior=round(log_loss(y[valid], baseline), 5),
        )
        output.append(result)
    return output


if __name__ == "__main__":
    report = evaluate()
    print(json.dumps(report, indent=2))
