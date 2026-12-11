# Vektor MMA

[![Vektor MMA](frontend/public/og-image.jpg)](https://www.vektormma.com/en)

Vektor MMA is an independent mixed martial arts platform for following events, exploring fight records and analyzing matchups. It covers the UFC and ten other promotions, including PFL, ONE Championship, RIZIN and the Bellator archive.

[Português](https://www.vektormma.com/) · [English](https://www.vektormma.com/en) · [Français](https://www.vektormma.com/fr) · [Español](https://www.vektormma.com/es)

## Explore the platform

| Area | What you can do |
| --- | --- |
| MMA hub | Browse upcoming cards and results, filter by promotion, host country or date, and search for fighters and events. [Open the hub](https://www.vektormma.com/en/mma) |
| Events | Follow published UFC results, reveal individual results with spoiler controls, and save upcoming cards as calendar files. [Browse events](https://www.vektormma.com/en/events) |
| MMA archive | Explore records, divisional rankings, UFC title reigns, championship bouts and cancelled matchups. [Fighters](https://www.vektormma.com/en/fighters) · [Champions and records](https://www.vektormma.com/en/champions) |
| Analysis | Simulate a matchup, see the factors behind the forecast and compare saved picks with official results. [Simulator](https://www.vektormma.com/en/predictor) · [Track record](https://www.vektormma.com/en/track-record) |

Schedules, results, search, athlete profiles, basic favorites and the public track record are free. Visitors can save favorites in their browser. Account favorites and alerts require configured sign-in and storage.

Premium adds full UFC simulator analysis, three- and five-round comparisons, saved card reviews, historical research and CSV exports. Running these features with real subscriptions requires Supabase Auth, Stripe and persistent SQLite storage. [Membership setup](docs/membership.md)

## Data and forecasts

Coverage and update frequency vary by promotion. Public sources supply event cards, records and statistics, while curated datasets supplement historical material such as UFC championship reigns. Confirmed start times are displayed in the viewer’s local time zone. When the source gives only a date, calendar export creates an all-day entry. Viewing links appear when confirmed for the selected country. [Sources and credits](https://www.vektormma.com/en/about) · [Historical UFC dataset](https://www.kaggle.com/datasets/larissapavan/ufc-historical-fight-dataset-19942026)

The UFC pre-fight model combines histogram gradient boosting and logistic regression. It evaluates both fighter orders and averages the estimates. SHAP is used to explain the factors behind a prediction. Published forecasts with recorded outcomes are scored by model version, including misses. Forecasts are statistical estimates for sports analysis. [Methodology](https://www.vektormma.com/en/model) · [Training report](docs/prefight-model-report.md)

## Run locally

Use Python 3.12 and Node.js compatible with the frontend toolchain. From the repository root, create the Python environment and start the FastAPI server.

```sh
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn backend.app.main:app --reload --port 8000
```

In another terminal, install the frontend dependencies and start Vite.

```sh
cd frontend
npm ci
npm run dev
```

The development frontend uses port 5173 and connects to the API on port 8000. On Windows, activate the Python environment with `.venv\Scripts\activate`. Override the API URL through `frontend/.env.local` using [the environment example](frontend/.env.example).

The frontend uses React, TypeScript, Vite and Tailwind CSS. FastAPI serves the data and model. Python and pandas handle data processing, and GitHub Actions runs the refresh workflow. The production configuration targets Vercel for the frontend and Railway for the API.

```sh
python -m pytest tests/backend
npm --prefix frontend test
npm --prefix frontend run build
```

The optional Portuguese explanation CLI uses a LangGraph workflow and templates over the local model and data.

```sh
python -m scripts.explain_prediction "Alex Pereira" "Israel Adesanya"
```

## Author

Created and maintained by **Larissa Pavan**. Vektor MMA operates independently of the promotions and data sources it covers.

[GitHub](https://github.com/larissapavan) · [LinkedIn](https://www.linkedin.com/in/larissacpavan/) · [YouTube](https://www.youtube.com/@Vektor-MMA) · [Instagram](https://www.instagram.com/vektormma) · [TikTok](https://www.tiktok.com/@vektormma)
