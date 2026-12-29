"""Shared egress proxy validation helpers for FirstPass."""

import os
from urllib.parse import urlparse


def use_egress_proxy() -> bool:
    return os.getenv("REQUIRE_EGRESS_PROXY", "false").lower() in ("1", "true", "yes")


def validated_proxy_url() -> str:
    proxy_url = os.getenv("EGRESS_PROXY_URL", "").strip()
    if not proxy_url:
        raise ValueError("Egress enforcement proxy is unavailable.")
    if any(ord(c) < 32 or c.isspace() for c in proxy_url):
        raise ValueError("Egress enforcement proxy URL contains invalid characters.")
    try:
        parsed = urlparse(proxy_url)
    except ValueError as exc:
        raise ValueError("Egress enforcement proxy URL is malformed.") from exc
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError("Egress enforcement proxy URL is invalid.")
    if (
        parsed.username
        or parsed.password
        or parsed.query
        or parsed.fragment
        or parsed.path not in ("", "/")
    ):
        raise ValueError("Egress enforcement proxy URL contains unsupported components.")
    try:
        port = parsed.port
    except ValueError as exc:
        raise ValueError("Egress enforcement proxy URL has an invalid port.") from exc
    if port is None or not (1 <= port <= 65535):
        raise ValueError("Egress enforcement proxy URL must specify a valid port.")
    return proxy_url
