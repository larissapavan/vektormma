"""Premium access and hosted billing for the UFC simulator."""

import hashlib
import hmac
import json
import os
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request as HTTPRequest
from urllib.request import urlopen

from fastapi import HTTPException, Request

ACTIVE_STATUSES = {"active", "trialing"}


def setting(name):
    return os.environ.get(name, "").strip()


def external(url, headers, fields=None, *, form=False):
    data = None
    if fields is not None:
        data = (urlencode(fields) if form else json.dumps(fields)).encode()
        headers = {**headers, "Content-Type": "application/x-www-form-urlencoded" if form else "application/json"}
    try:
        with urlopen(HTTPRequest(url, data=data, headers=headers), timeout=8) as response:
            return json.load(response)
    except HTTPError as exc:
        if exc.code in (400, 401, 403, 422, 429) and "apikey" in headers:
            raise HTTPException(429 if exc.code == 429 else 401, "Authentication failed") from exc
        raise HTTPException(502, "Membership provider unavailable") from exc
    except (URLError, TimeoutError, ValueError) as exc:
        raise HTTPException(502, "Membership provider unavailable") from exc


def storage_path() -> str:
    """On Railway, never initialize accounts on the disposable container disk."""
    path = setting("MEMBERSHIP_DB")
    if not path or not setting("RAILWAY_ENVIRONMENT_ID"):
        return path
    mount = Path(setting("RAILWAY_VOLUME_MOUNT_PATH"))
    target = Path(path)
    if not mount.is_absolute() or not target.is_absolute():
        return ""
    try:
        root = mount.resolve(strict=True)
        resolved = target.resolve()
        if root == Path("/") or root not in resolved.parents or not resolved.parent.is_dir():
            return ""
        return str(resolved)
    except (OSError, RuntimeError):
        return ""


def auth_ready():
    return bool(storage_path() and setting("SUPABASE_URL") and setting("SUPABASE_ANON_KEY"))


def billing_ready():
    return auth_ready() and all(setting(key) for key in (
        "STRIPE_SECRET_KEY", "STRIPE_PRICE_ID", "STRIPE_WEBHOOK_SECRET", "MEMBERSHIP_APP_URL",
    ))


def supabase(path, fields=None, token=None):
    if not auth_ready():
        raise HTTPException(503, "Accounts unavailable")
    headers = {"apikey": setting("SUPABASE_ANON_KEY")}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return external(f"{setting('SUPABASE_URL').rstrip('/')}/auth/v1/{path}", headers, fields)


def stripe(path, fields=None, idempotency_key=None):
    headers = {"Authorization": f"Bearer {setting('STRIPE_SECRET_KEY')}", "Stripe-Version": "2024-06-20"}
    if idempotency_key:
        headers["Idempotency-Key"] = idempotency_key
    return external(f"https://api.stripe.com/v1/{path}", headers, fields, form=True)


@contextmanager
def database():
    path = storage_path()
    if not path:
        raise HTTPException(503, "Membership storage unavailable")
    db = sqlite3.connect(path, timeout=20)
    db.row_factory = sqlite3.Row
    try:
        db.executescript("""
            CREATE TABLE IF NOT EXISTS members (
                id TEXT PRIMARY KEY, email TEXT NOT NULL, manual INTEGER NOT NULL DEFAULT 0,
                customer TEXT UNIQUE, checkout TEXT, subscription_status TEXT
            );
            CREATE TABLE IF NOT EXISTS membership_audit (
                id INTEGER PRIMARY KEY, member_id TEXT NOT NULL, actor TEXT NOT NULL,
                action TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            CREATE TABLE IF NOT EXISTS stripe_events (id TEXT PRIMARY KEY);
            CREATE TABLE IF NOT EXISTS mma_favorites (
                member_id TEXT NOT NULL, kind TEXT NOT NULL, org TEXT NOT NULL, item_id TEXT NOT NULL,
                PRIMARY KEY(member_id, kind, org, item_id)
            );
            CREATE TABLE IF NOT EXISTS mma_favorite_snapshots (
                member_id TEXT NOT NULL, kind TEXT NOT NULL, org TEXT NOT NULL, item_id TEXT NOT NULL,
                snapshot TEXT NOT NULL, PRIMARY KEY(member_id, kind, org, item_id)
            );
            CREATE TABLE IF NOT EXISTS followed_cards (
                member_id TEXT NOT NULL, slug TEXT NOT NULL, name TEXT NOT NULL, event_date TEXT,
                saved_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
                snapshot TEXT NOT NULL, PRIMARY KEY(member_id, slug)
            );
        """)
        with db:
            yield db
    finally:
        db.close()


def member(request: Request, *, required=False):
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not token:
        if required:
            raise HTTPException(401, "Sign in required")
        return None
    user = supabase("user", token=token)
    if not user.get("id") or not user.get("email_confirmed_at") or not user.get("email"):
        raise HTTPException(403, "Confirm your email to continue")
    with database() as db:
        db.execute(
            "INSERT INTO members (id, email) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET email=excluded.email "
            "WHERE email != excluded.email",
            (user["id"], user["email"]),
        )
        return db.execute("SELECT * FROM members WHERE id = ?", (user["id"],)).fetchone()


def has_premium(account):
    return account is not None and (bool(account["manual"]) or account["subscription_status"] in ACTIVE_STATUSES)


def app_url():
    return setting("MEMBERSHIP_APP_URL").rstrip("/")


def checkout(account):
    if not billing_ready():
        raise HTTPException(503, "Billing unavailable")
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        account = db.execute("SELECT * FROM members WHERE id = ?", (account["id"],)).fetchone()
        if has_premium(account):
            raise HTTPException(409, "Premium already active")
        customer = account["customer"]
        if not customer:
            customer = stripe("customers", {"email": account["email"]}, f"vektor-member-{account['id']}")["id"]
            db.execute("UPDATE members SET customer = ? WHERE id = ?", (customer, account["id"]))
        previous = account["checkout"]
        if previous:
            session = stripe(f"checkout/sessions/{previous}")
            if session["status"] == "open" and session.get("url"):
                if (session.get("consent_collection") or {}).get("terms_of_service") == "required":
                    return session["url"]
                # Open sessions from before terms acceptance was required must not bypass it.
                stripe(f"checkout/sessions/{previous}/expire", {})
        # Also catches subscriptions whose webhook has not yet arrived and ones that need payment recovery.
        subscriptions = stripe("subscriptions?" + urlencode({"customer": customer, "status": "all", "limit": 100}))
        if any(item["status"] not in {"canceled", "incomplete_expired"} for item in subscriptions["data"]):
            raise HTTPException(409, "Manage your existing subscription in the billing portal")
        params = {
            "customer": customer, "mode": "subscription", "line_items[0][price]": setting("STRIPE_PRICE_ID"),
            "consent_collection[terms_of_service]": "required",
            "line_items[0][quantity]": 1, "success_url": f"{app_url()}/predictor?billing=success",
            "cancel_url": f"{app_url()}/predictor?billing=cancelled",
        }
        session = stripe("checkout/sessions", params, f"vektor-checkout-terms-{customer}-{previous or 'first'}")
        db.execute("UPDATE members SET checkout = ? WHERE id = ?", (session["id"], account["id"]))
        return session["url"]


def stripe_event(payload: bytes, signature: str):
    if not billing_ready():
        raise HTTPException(503, "Billing unavailable")
    parts = [item.partition("=") for item in signature.split(",")]
    try:
        timestamp = int(next(value for key, _, value in parts if key == "t"))
    except (StopIteration, ValueError) as exc:
        raise HTTPException(400, "Invalid webhook signature") from exc
    expected = hmac.new(setting("STRIPE_WEBHOOK_SECRET").encode(), f"{timestamp}.".encode() + payload, hashlib.sha256).hexdigest()
    if abs(time.time() - timestamp) > 300 or not any(
        key == "v1" and hmac.compare_digest(expected.encode(), value.encode()) for key, _, value in parts
    ):
        raise HTTPException(400, "Invalid webhook signature")
    event = json.loads(payload)
    if event["type"] not in {
        "customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted",
        "checkout.session.completed",
    }:
        return
    customer = event["data"]["object"].get("customer")
    with database() as db:
        db.execute("BEGIN IMMEDIATE")
        account = db.execute("SELECT id FROM members WHERE customer = ?", (customer,)).fetchone()
        if not account or db.execute("SELECT 1 FROM stripe_events WHERE id = ?", (event["id"],)).fetchone():
            return
        subscriptions = stripe("subscriptions?" + urlencode({"customer": customer, "status": "all", "limit": 100}))
        priced = [
            item["status"] for item in subscriptions["data"]
            if any(line["price"]["id"] == setting("STRIPE_PRICE_ID") for line in item["items"]["data"])
        ]
        status = next((status for status in priced if status in ACTIVE_STATUSES), priced[0] if priced else None)
        db.execute("UPDATE members SET subscription_status = ? WHERE id = ?", (status, account["id"]))
        db.execute("INSERT INTO stripe_events VALUES (?)", (event["id"],))
