import hashlib
import hmac
import json
import time

from backend.app.services import membership


def test_access_follows_confirmed_identity_and_billing_status(client, monkeypatch, tmp_path):
    for key, value in {
        "SUPABASE_URL": "https://accounts.invalid",
        "SUPABASE_ANON_KEY": "test-key",
        "MEMBERSHIP_DB": str(tmp_path / "membership.db"),
        "MEMBERSHIP_APP_URL": "https://app.invalid",
        "STRIPE_SECRET_KEY": "test-stripe",
        "STRIPE_PRICE_ID": "price_monthly",
        "STRIPE_WEBHOOK_SECRET": "test-signing",
    }.items():
        monkeypatch.setenv(key, value)

    def supabase(path, fields=None, token=None):
        assert path == "user"
        return {"id": "account", "email": "member@example.com", "email_confirmed_at": token == "confirmed"}

    monkeypatch.setattr(membership, "supabase", supabase)
    assert client.get("/membership/account", headers={"Authorization": "Bearer unconfirmed"}).status_code == 403
    headers = {"Authorization": "Bearer confirmed"}
    assert not client.get("/membership/account", headers=headers).json()["premium"]

    subscription_status = "active"
    stripe_calls = []

    def stripe(path, fields=None, idempotency_key=None):
        stripe_calls.append(path)
        if path == "customers":
            return {"id": "cus_member"}
        if path == "checkout/sessions":
            assert fields["line_items[0][price]"] == "price_monthly"
            assert fields["consent_collection[terms_of_service]"] == "required"
            return {"id": "cs_member", "url": "https://checkout.stripe.com/test"}
        if path == "checkout/sessions/cs_member":
            return {"status": "open", "url": "https://checkout.stripe.com/test", "consent_collection": {"terms_of_service": "required"}}
        return {"data": [
            {"status": subscription_status, "items": {"data": [{"price": {"id": "price_monthly"}}]}},
        ] if subscription_status else []}

    monkeypatch.setattr(membership, "stripe", stripe)
    subscription_status = None
    for _ in range(2):
        assert client.post("/membership/checkout", headers=headers).json()["url"] == "https://checkout.stripe.com/test"
    assert stripe_calls.count("checkout/sessions") == 1

    def webhook(event_id):
        payload = json.dumps({
            "id": event_id, "type": "customer.subscription.updated", "data": {"object": {"customer": "cus_member"}},
        }).encode()
        now = int(time.time())
        signature = hmac.new(b"test-signing", f"{now}.".encode() + payload, hashlib.sha256).hexdigest()
        return client.post("/membership/stripe-webhook", content=payload, headers={"Stripe-Signature": f"t={now},v1={signature}"})

    assert client.post("/membership/stripe-webhook", content=b"{}").status_code == 400
    subscription_status = "active"
    assert webhook("evt_active").status_code == 200
    assert client.get("/membership/account", headers=headers).json()["premium"]
    calls_before_retry = len(stripe_calls)
    assert webhook("evt_active").status_code == 200
    assert len(stripe_calls) == calls_before_retry
    subscription_status = "canceled"
    assert webhook("evt_canceled").status_code == 200
    assert not client.get("/membership/account", headers=headers).json()["premium"]


def test_railway_requires_persistent_path(tmp_path, monkeypatch):
    import pytest
    from fastapi import HTTPException

    volume = tmp_path / "data"
    volume.mkdir()
    monkeypatch.setenv("RAILWAY_ENVIRONMENT_ID", "production")
    monkeypatch.setenv("SUPABASE_URL", "https://accounts.invalid")
    monkeypatch.setenv("SUPABASE_ANON_KEY", "test-key")
    monkeypatch.setenv("MEMBERSHIP_DB", str(volume / "members.db"))
    monkeypatch.delenv("RAILWAY_VOLUME_MOUNT_PATH", raising=False)
    assert not membership.auth_ready()
    monkeypatch.setenv("RAILWAY_VOLUME_MOUNT_PATH", str(volume))
    assert membership.auth_ready()
    (volume / "link").symlink_to(tmp_path)
    for path in (tmp_path / "data-copy.db", volume / "link" / "outside.db"):
        monkeypatch.setenv("MEMBERSHIP_DB", str(path))
        assert not membership.auth_ready()
        with pytest.raises(HTTPException) as exc, membership.database():
            pass
        assert exc.value.status_code == 503
        assert not path.exists()
