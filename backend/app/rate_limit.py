"""Rate limiting: who counts as "the same visitor".

Behind a proxy the connection comes from the proxy, not from the visitor, so keying on the connection address would put
every visitor in one bucket. The proxy tells us who it saw in X-Forwarded-For, but only the proxies we run or trust can
be believed: each one appends the address it saw to the end of the list, while everything to the left of them was
written by the client and can say anything.

TRUSTED_PROXY_HOPS is how many proxies sit between the visitor and this app. The key is then the entry that many places
from the right, the address the outermost trusted proxy saw. The default is 0: ignore the header and use the connection
address, which is the right answer when nothing sits in front of the app (and is what the app did before this setting).

Do not point uvicorn's --forwarded-allow-ips at "*" to get the same result: uvicorn then takes the first entry of the
list, and the first entry is the one a client can forge.

The deployment disables Uvicorn's proxy-header processing so the fallback always uses the socket peer.
RATE_LIMIT_DEBUG=1 reports the header length and whether a forwarded address was selected, without logging IPs.
"""

from __future__ import annotations

import ipaddress
import logging
import os

from slowapi import Limiter
from slowapi.util import get_remote_address
from starlette.requests import Request

logger = logging.getLogger(__name__)

DEBUG_LOG_LIMIT = 50


def _hops_from_env() -> int:
    raw = os.getenv("TRUSTED_PROXY_HOPS", "0").strip()
    try:
        return max(int(raw), 0)
    except ValueError:
        logger.warning("TRUSTED_PROXY_HOPS=%r is not a whole number; using 0 (the connection address).", raw)
        return 0


TRUSTED_PROXY_HOPS = _hops_from_env()
_debug_budget = DEBUG_LOG_LIMIT if os.getenv("RATE_LIMIT_DEBUG", "").strip().lower() in {"1", "true", "yes"} else 0


def client_ip(request: Request) -> str:
    """The limiter key: the visitor's address as seen by the outermost trusted proxy, else the connection address."""
    address = get_remote_address(request)
    forwarded = ",".join(request.headers.getlist("x-forwarded-for"))
    entries = [entry.strip() for entry in forwarded.split(",") if entry.strip()]
    source = "connection"

    # Fewer entries than proxies means the request did not come through the chain we expect.
    if 0 < TRUSTED_PROXY_HOPS <= len(entries):
        try:
            address = _canonical_ip(entries[-TRUSTED_PROXY_HOPS])
            source = "forwarded"
        except ValueError:
            pass

    global _debug_budget
    if _debug_budget > 0:
        _debug_budget -= 1
        logger.info("rate limit source=%s forwarded_entries=%d trusted_hops=%d", source, len(entries), TRUSTED_PROXY_HOPS)
    return address


def _canonical_ip(value: str) -> str:
    if "%" in value:
        raise ValueError("Scoped IP addresses are not valid in X-Forwarded-For")
    address = ipaddress.ip_address(value)
    if isinstance(address, ipaddress.IPv6Address) and address.ipv4_mapped:
        return str(address.ipv4_mapped)
    return str(address)


limiter = Limiter(key_func=client_ip)
