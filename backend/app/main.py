from __future__ import annotations

import logging
import os
import time
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from backend.app.dependencies import get_prediction_service, set_prediction_service
from backend.app.rate_limit import limiter
from backend.app.routers.cancelled_fights import build_cancelled_fights_router
from backend.app.routers.card_follow import router as card_follow_router
from backend.app.routers.champions import router as champions_router
from backend.app.routers.events import router as events_router
from backend.app.routers.fight_history import router as fight_history_router
from backend.app.routers.fighters import router as fighters_router
from backend.app.routers.game import build_game_router
from backend.app.routers.gyms import router as gyms_router
from backend.app.routers.membership import router as membership_router
from backend.app.routers.meta import build_meta_router
from backend.app.routers.mma_library import router as mma_library_router
from backend.app.routers.monitor import router as monitor_router
from backend.app.routers.news import router as news_router
from backend.app.routers.orgs import router as orgs_router
from backend.app.routers.prediction import build_prediction_router
from backend.app.routers.rankings import router as rankings_router
from backend.app.routers.record_book import router as record_book_router
from backend.app.routers.results import router as results_router
from backend.app.routers.track_record import router as track_record_router
from backend.app.services.monitor_service import monitor
from backend.app.services.prediction_service import PredictionService
from backend.app.services.prefight_service import build_prediction_service
from backend.app.utils.edge_cache import edge_cache_headers

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO"),
    format="%(asctime)s %(levelname)s %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)


def build_allowed_origins() -> list[str]:
    env_value = os.getenv("FRONTEND_ORIGINS", "")
    env_origins = [origin.strip() for origin in env_value.split(",") if origin.strip()]
    defaults = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://ufc-predictor.vercel.app",
        "https://ufcfightpredictor.vercel.app",
        "https://fight-intelligence.vercel.app",
        "https://www.vektormma.com",
        "https://vektormma.com",
    ]
    return list(dict.fromkeys(defaults + env_origins))


prediction_service: PredictionService | None = None


@asynccontextmanager
async def lifespan(_: FastAPI):
    global prediction_service
    try:
        service = build_prediction_service()
        set_prediction_service(service)
        prediction_service = service
        logger.info("Prediction service initialized with %d features.", len(service.feature_columns))
    except Exception:
        logger.exception("Failed to initialize prediction service.")
        set_prediction_service(None)
        prediction_service = None
    try:
        # The fighter list takes seconds to build and is asked for by the health check on the very first visit: build it now.
        from backend.app.services.catalog_service import list_fighters

        logger.info("Fighter profiles ready: %d.", len(list_fighters(ufc_only=True)))
    except Exception:
        logger.exception("Could not warm the fighter list.")
    try:
        yield
    finally:
        set_prediction_service(None)
        prediction_service = None


app = FastAPI(
    title="Vektor MMA API",
    version="2.0.0",
    description="Backend service for predicting UFC fight outcomes with ML-powered analysis.",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)  # type: ignore[arg-type]  # slowapi types its handler for RateLimitExceeded only
app.add_middleware(SlowAPIMiddleware)
# The fighter catalog is a few MB of repetitive JSON; it shrinks ~10x on the wire.
app.add_middleware(GZipMiddleware, minimum_size=1024)

app.add_middleware(
    CORSMiddleware,
    allow_origins=build_allowed_origins(),
    # Scoped to this project's own Vercel preview deployments (e.g.
    # ufc-predictor-git-<branch>-<team>.vercel.app, fight-intelligence-git-...), not any *.vercel.app site.
    allow_origin_regex=r"https://(ufc-predictor|ufcfightpredictor|fight-intelligence|vektormma)[a-z0-9-]*\.vercel\.app",
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
    expose_headers=["X-Total-Count"],
)


@app.middleware("http")
async def add_edge_cache_headers(request: Request, call_next):
    response = await call_next(request)
    if request.method == "GET" and response.status_code == 200 and "Cache-Control" in response.headers:
        for name, value in edge_cache_headers(response.headers["Cache-Control"]).items():
            response.headers[name] = value
    return response


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-Permitted-Cross-Domain-Policies"] = "none"
    if response.status_code >= 400:
        response.headers["Cache-Control"] = "no-store"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Strict-Transport-Security"] = "max-age=63072000; includeSubDomains"
    return response


# Added last, so it is the outermost: it times everything the others do and sees an exception before it becomes a 500.
@app.middleware("http")
async def time_requests(request: Request, call_next):
    started = time.perf_counter()
    status = 499  # the visitor left before the answer: not a failure of ours
    try:
        response = await call_next(request)
        status = response.status_code
        return response
    except Exception:
        status = 500
        raise
    finally:
        # The route's template (/fighters/{name}/elo), never the address itself: no fighter, no query, and few of them.
        route = getattr(request.scope.get("route"), "path", "(no route)")
        monitor.request(f"{request.method} {route}", status, (time.perf_counter() - started) * 1000)


app.include_router(build_meta_router(get_prediction_service))
app.include_router(monitor_router)
app.include_router(fighters_router)
app.include_router(events_router)
app.include_router(rankings_router)
app.include_router(fight_history_router)
app.include_router(champions_router)
app.include_router(record_book_router)
app.include_router(build_cancelled_fights_router(get_prediction_service))
app.include_router(build_game_router(get_prediction_service))
app.include_router(news_router)
app.include_router(orgs_router)
app.include_router(gyms_router)
app.include_router(track_record_router)
app.include_router(results_router)
app.include_router(build_prediction_router(get_prediction_service))
app.include_router(membership_router)
app.include_router(card_follow_router)
app.include_router(mma_library_router)
