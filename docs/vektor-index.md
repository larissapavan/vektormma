# Vektor Index v1

This experimental score describes recent UFC performance on a 0–100 scale. It does not estimate win probability. A fighter needs at least three eligible bouts. The maximum window is five. A bout needs a winner, a unique pair of matching stats rows and at least one significant strike attempted by each fighter. Coverage can differ by era and athlete. Profiles with ambiguous source identities are withheld for review.

| Weight | Per-bout component |
| --- | --- |
| 25% | Opponent’s previous UFC wins plus one, divided by previous decided bouts plus two |
| 20% | Win indicator |
| 15% | Significant strikes landed divided by attempts |
| 15% | Fraction of the opponent’s significant attempts avoided |
| 15% | Share of all significant strikes landed in the bout, 0.5 when neither fighter landed |
| 10% | Outlanding the opponent scores 1, an equal count scores 0.5, otherwise 0 |

Each bout has equal weight within each component. The weighted sum uses unrounded values. Dominance and consistency measure striking only. The weights are editorial choices. They have not been optimized or validated prospectively. Division, age, grappling and inactivity may affect comparisons.

## Evaluation

The chronological replay evaluates bouts from 2024 onward with a known winner and two different eligible scores. All bouts on the same date are evaluated before updating either history. The benchmark compares recent win rates on that same sample, splitting ties equally. Repeated fighters and retrospective revisions limit inference. A higher observed rate alone does not establish statistical superiority.

The separate division report uses resolved logged predictions with matched divisions and a logging date no later than the event date. Dates alone cannot establish the time of a same-day entry. Brier and log loss use the stored confidence in the selected winner. Natural logs use a floor of 1e-15. Small groups are descriptive.

## Maintenance

Run `python -m scripts.validate_data` then `python -m scripts.performance_index` after refreshing the SEO cards. The daily workflow stages both public reports. Inspect warnings about conflicting identities and reused competition IDs before merging any data refresh. Never substitute another bout’s stats for missing observations.

Confidence drift is the total variation distance across five ten-percentage-point bins from 50% to 100% in consecutive windows of 30 eligible predictions. A distance of 0.30 triggers a workflow warning for review. This heuristic can reflect changes in model versions or fight mix. Review inputs and outcomes before drawing conclusions.

The frontend build checks an initial budget of 280 KiB of gzipped local scripts, styles and preloads on six key routes. It excludes API calls, media, third-party scripts and dynamic imports. The end-to-end tests check the new panels at 360 CSS pixels with axe. Physical devices and manual assistive-technology checks remain separate.
