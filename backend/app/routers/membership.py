"""Account session, checkout and Stripe webhook endpoints."""

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from backend.app.rate_limit import limiter
from backend.app.services import membership

router = APIRouter(prefix="/membership", tags=["membership"])


class Credentials(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=8, max_length=256)


@router.get("/account")
def account(request: Request, response: Response):
    response.headers["Cache-Control"] = "private, no-store"
    user = membership.member(request)
    return {
        "email": user["email"] if user else None,
        "premium": membership.has_premium(user),
        "billing_portal": bool(user and user["customer"] and membership.billing_ready()),
        "accounts_available": membership.auth_ready(),
        "billing_available": membership.billing_ready(),
    }


@router.post("/sign-in")
@limiter.limit("10/minute")
def sign_in(request: Request, credentials: Credentials, response: Response):
    response.headers["Cache-Control"] = "private, no-store"
    result = membership.supabase("token?grant_type=password", credentials.model_dump())
    return {"access_token": result["access_token"]}


@router.post("/sign-up")
@limiter.limit("5/minute")
def sign_up(request: Request, credentials: Credentials):
    membership.supabase("signup", credentials.model_dump())
    return {"ok": True}


@router.post("/checkout")
@limiter.limit("5/minute")
def checkout(request: Request, response: Response):
    response.headers["Cache-Control"] = "private, no-store"
    return {"url": membership.checkout(membership.member(request, required=True))}


@router.post("/portal")
@limiter.limit("5/minute")
def portal(request: Request, response: Response):
    response.headers["Cache-Control"] = "private, no-store"
    user = membership.member(request, required=True)
    if not membership.billing_ready() or not user["customer"]:
        raise HTTPException(409, "Billing portal unavailable")
    session = membership.stripe("billing_portal/sessions", {
        "customer": user["customer"], "return_url": f"{membership.app_url()}/predictor",
    })
    return {"url": session["url"]}


@router.post("/stripe-webhook")
async def webhook(request: Request):
    await run_in_threadpool(membership.stripe_event, await request.body(), request.headers.get("stripe-signature", ""))
    return {"ok": True}
