"""Web backend for pentest-recon — with MANDATORY domain-ownership verification.

Flow:
  1. POST /verify/start  {domain}      -> returns a token + how to prove ownership
  2. (user adds DNS TXT record OR uploads the file to their site)
  3. POST /verify/check  {domain}      -> confirms ownership, marks domain verified
  4. POST /scan          {domain,...}  -> ONLY runs if domain is verified
  5. GET  /scan/{id}                   -> status + live progress + report

Why verification is non-negotiable: without it, this becomes a service that lets
anyone attack any site through your server — that's unauthorized access, and you
(the operator) are liable. Ownership proof is what makes each scan authorized.

Run:  uvicorn backend:app --reload
"""

import asyncio
from collections import defaultdict, deque
from datetime import datetime, timezone
import hashlib
import hmac
import ipaddress
import os
import secrets
import socket
import time
import uuid
from urllib.parse import urlparse

try:
    from dotenv import load_dotenv
    load_dotenv()          # reads .env so ANTHROPIC_API_KEY is set automatically
except ImportError:
    pass

import dns.resolver
import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

import pentest_recon as P  # your single-file server; we call its functions directly
from proxy_config import use_egress_proxy as _use_egress_proxy
from proxy_config import validated_proxy_url as _raw_validated_proxy_url

app = FastAPI(title="FirstPass Security Scanner API")

_cors_origins = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://localhost:3000").split(",")
    if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "X-Scan-Token", "Authorization"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Cache-Control"] = "no-store"
    return response

# --- simple in-memory stores (swap for a real DB in production) -------------
VERIFY_TOKENS: dict[str, str] = {}     # domain -> token (pending)
VERIFIED: set[str] = set()             # domains proven owned
SCANS: dict[str, dict] = {}            # scan_id -> scan state & report
_scan_lock = asyncio.Lock()            # serialize scans (tool has one global scope)

STEP_DEFS = [
    ("resolving_domain", "Resolving domain"),
    ("crawling_routes", "Crawling public routes"),
    ("exposed_secrets", "Testing for exposed secrets"),
    ("access_control", "Checking access control"),
    ("compiling_report", "Compiling report"),
]


def _initial_steps() -> list[dict]:
    return [
        {"id": sid, "label": label, "status": "pending", "detail": None}
        for sid, label in STEP_DEFS
    ]


def _domain(raw: str) -> str:
    raw = raw.strip()
    if not raw:
        return ""
    if "://" in raw:
        parsed = urlparse(raw)
        if parsed.scheme not in ("http", "https"):
            return ""
        host = parsed.hostname
    else:
        host = raw.split("/")[0].split(":")[0]
    return (host or "").lower().rstrip(".")


def _is_blocked_ip(ip_str: str) -> bool:
    try:
        ip = ipaddress.ip_address(ip_str)
    except ValueError:
        return True
    # Unwrap IPv4-mapped IPv6 addresses (e.g., ::ffff:127.0.0.1)
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    return (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def _get_dns_resolver() -> dns.resolver.Resolver:
    resolver = dns.resolver.Resolver(configure=not _use_egress_proxy())
    resolver.timeout = 2.0
    resolver.lifetime = 4.0
    if _use_egress_proxy():
        dns_host = os.getenv("DNS_RESOLVER_HOST", "172.24.0.53").strip()
        try:
            ipaddress.ip_address(dns_host)
            resolver.nameservers = [dns_host]
        except ValueError:
            try:
                resolver.nameservers = [socket.gethostbyname(dns_host)]
            except OSError as exc:
                raise HTTPException(503, "DNS resolver hostname could not be resolved.") from exc
    return resolver


def _resolve_public_ips(domain: str) -> set[str]:
    if not domain or len(domain) > 253 or any(c.isspace() for c in domain):
        raise HTTPException(400, "Invalid domain.")
    if (
        domain in ("localhost", "ip6-localhost", "metadata.google.internal")
        or domain.endswith((".local", ".internal", ".localhost"))
    ):
        raise HTTPException(400, "Local and internal hostnames are not permitted.")
    # Block literal IP addresses (including hex/octal/int forms if parsed)
    try:
        ipaddress.ip_address(domain)
        raise HTTPException(400, "IP addresses are not permitted; provide a public domain name.")
    except ValueError:
        pass
    resolved_ips: set[str] = set()
    if _use_egress_proxy():
        resolver = _get_dns_resolver()
        for rtype in ("A", "AAAA"):
            try:
                answers = resolver.resolve(domain, rtype)
                for r in answers:
                    resolved_ips.add(r.to_text().strip())
            except (dns.resolver.NXDOMAIN, dns.resolver.NoAnswer):
                continue
            except (dns.resolver.LifetimeTimeout, dns.resolver.NoNameservers, dns.exception.Timeout) as exc:
                raise HTTPException(503, "DNS resolver unavailable.") from exc
    else:
        try:
            infos = socket.getaddrinfo(domain, None)
        except socket.gaierror:
            raise HTTPException(400, "Domain could not be resolved.")
        resolved_ips = {info[4][0] for info in infos if info[4]}
    if not resolved_ips:
        raise HTTPException(400, "Domain did not resolve to any IP address.")
    for ip_str in resolved_ips:
        if _is_blocked_ip(ip_str):
            raise HTTPException(400, "Target resolves to a restricted or private network address.")
    return resolved_ips


def _validate_public_domain(domain: str) -> str:
    _resolve_public_ips(domain)
    return domain


_RATE_LIMIT_WINDOW = 60.0
_RATE_LIMIT_MAX = int(os.getenv("RATE_LIMIT_PER_MINUTE", "30"))
_RATE_BUCKETS: dict[str, deque[float]] = defaultdict(deque)
MAX_QUEUED_SCANS = int(os.getenv("MAX_QUEUED_SCANS", "10"))
SCAN_TIMEOUT_SECONDS = int(os.getenv("SCAN_TIMEOUT_SECONDS", "300"))


def _validated_proxy_url() -> str:
    try:
        return _raw_validated_proxy_url()
    except ValueError as exc:
        raise HTTPException(503, str(exc)) from exc


def _check_egress_ready():
    if not _use_egress_proxy():
        return
    proxy_url = _validated_proxy_url()
    parsed = urlparse(proxy_url)
    host = parsed.hostname
    port = parsed.port or (443 if parsed.scheme == "https" else 80)
    try:
        with socket.create_connection((host, port), timeout=2):
            pass
    except OSError:
        raise HTTPException(503, "Egress enforcement proxy is unreachable.")


def _enforce_rate_limit(request: Request):
    client_ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    bucket = _RATE_BUCKETS[client_ip]
    while bucket and now - bucket[0] > _RATE_LIMIT_WINDOW:
        bucket.popleft()
    if len(bucket) >= _RATE_LIMIT_MAX:
        raise HTTPException(429, "Rate limit exceeded. Please wait before making more requests.")
    bucket.append(now)


def _normalize_severity(raw: str | None) -> str:
    s = (raw or "info").strip().lower()
    if s in ("critical", "crit"):
        return "critical"
    if s in ("high",):
        return "high"
    if s in ("medium", "med", "moderate"):
        return "medium"
    if s in ("low",):
        return "low"
    return "info"


def _compute_posture(status: str, severity_counts: dict[str, int],
                     checks_failed: int, checks_completed: int) -> str:
    if status == "error":
        return "Scan failed"
    if status == "incomplete" or checks_failed > 0 or checks_completed == 0:
        return "Scan incomplete"
    if severity_counts.get("critical", 0) > 0:
        return "Critical issues found"
    if severity_counts.get("high", 0) > 0:
        return "High-risk issues found"
    if severity_counts.get("medium", 0) > 0 or severity_counts.get("low", 0) > 0:
        return "Issues requiring attention"
    return "No issues detected in completed checks"


def _extract_structured_findings(summary: dict, target: str) -> list[dict]:
    """Build structured findings directly from real scan results."""
    findings: list[dict] = []

    # 1. Confirmed XSS (Critical)
    ac = summary.get("active_candidates") or {}
    for x in ac.get("confirmed_xss") or []:
        findings.append({
            "title": f"Confirmed Cross-Site Scripting (XSS) on {x.get('parameter', 'parameter')}",
            "severity": "Critical",
            "affected_url": x.get("url") or target,
            "what": f"Executable XSS payload confirmed in browser for parameter `{x.get('parameter', '?')}`.",
            "why": "Attackers can execute arbitrary JavaScript in victims' browsers, hijack sessions, or exfiltrate data.",
            "fix": "Context-aware output encoding and strict Content-Security-Policy (CSP) headers.",
            "evidence": x.get("payload") or x.get("evidence"),
        })

    # 2. Nuclei findings
    for n in summary.get("nuclei") or []:
        if not isinstance(n, dict):
            continue
        sev = _normalize_severity(n.get("severity")).capitalize()
        if sev == "Info":
            sev = "Informational"
        findings.append({
            "title": n.get("name") or n.get("template_id") or "Automated vulnerability finding",
            "severity": sev,
            "affected_url": n.get("matched_at") or target,
            "what": n.get("description") or f"Detected by automated template `{n.get('template_id', 'nuclei')}`.",
            "why": "Automated vulnerability signatures indicate a known misconfiguration or exposure.",
            "fix": n.get("remediation") or "Review the affected endpoint and apply vendor/framework hardening.",
            "evidence": n.get("matched_at"),
        })

    # 3. Exposed secrets in JS / deep secrets
    for sec in (summary.get("js_secrets") or []) + (summary.get("deep_secrets") or []):
        if not isinstance(sec, dict):
            continue
        findings.append({
            "title": f"Potential exposed secret: {sec.get('type', 'Credential')}",
            "severity": "High",
            "affected_url": sec.get("url") or sec.get("file") or target,
            "what": f"A {sec.get('type', 'secret pattern')} was detected in client-accessible assets.",
            "why": "Exposed credentials or tokens in public JS can grant unauthorized access to APIs or services.",
            "fix": "Revoke and rotate the exposed credential immediately and move secrets to server-side environment variables.",
            "evidence": sec.get("match_redacted") or sec.get("file"),
        })

    # 4. Missing security headers
    hdr = summary.get("headers") or {}
    missing = hdr.get("missing") or []
    if missing:
        findings.append({
            "title": "Missing HTTP security headers",
            "severity": "Medium",
            "affected_url": target,
            "what": f"Missing recommended security headers: {', '.join(missing)}.",
            "why": "Missing security headers weaken browser-side protections against clickjacking, MIME sniffing, and XSS.",
            "fix": f"Configure your web server or CDN to send: {', '.join(missing)}.",
            "evidence": ", ".join(missing),
        })

    return findings


def _calculate_progress(steps: list[dict], status: str) -> int:
    if status == "done":
        return 100
    total = len(steps) or 1
    finished = sum(1 for st in steps if st["status"] in ("completed", "failed", "skipped"))
    # Never report 100% until status is explicitly "done"
    return min(95, int((finished / total) * 100))


class DomainIn(BaseModel):
    domain: str


class ScanIn(BaseModel):
    domain: str
    out_of_scope: list[str] = []
    active_scan: bool = False   # off by default: recon + nuclei, no injection probing


# --- ownership verification -------------------------------------------------

@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/verify/start")
def verify_start(body: DomainIn, request: Request):
    _enforce_rate_limit(request)
    d = _validate_public_domain(_domain(body.domain))
    token = "pentest-verify=" + secrets.token_hex(16)
    VERIFY_TOKENS[d] = token
    return {
        "domain": d,
        "token": token,
        "methods": {
            "dns_txt": {"record": f"_pentest-verify.{d}", "type": "TXT",
                        "value": token},
            "file": {"url": f"https://{d}/.well-known/pentest-verify.txt",
                     "contents": token},
        },
        "note": "Add EITHER the DNS TXT record OR host the file, then call "
                "/verify/check. This proves you control the domain.",
    }


@app.post("/verify/check")
async def verify_check(body: DomainIn, request: Request):
    _enforce_rate_limit(request)
    d = _validate_public_domain(_domain(body.domain))
    token = VERIFY_TOKENS.get(d)
    if not token:
        raise HTTPException(400, "Call /verify/start first.")
    # method 1: DNS TXT
    try:
        resolver = _get_dns_resolver()
        for r in resolver.resolve(f"_pentest-verify.{d}", "TXT"):
            if token in r.to_text().strip('"'):
                VERIFIED.add(d)
                return {"domain": d, "verified": True, "method": "dns_txt"}
    except (dns.resolver.NXDOMAIN, dns.resolver.NoAnswer):
        pass
    except (dns.resolver.LifetimeTimeout, dns.resolver.NoNameservers, dns.exception.Timeout) as exc:
        raise HTTPException(503, "DNS resolver unavailable.") from exc
    # method 2: well-known file (re-validate DNS, verify connected peer IP, stream <= 4096 bytes, no redirects)
    try:
        allowed_ips = _resolve_public_ips(d)
        use_proxy = _use_egress_proxy()
        proxy_url = _validated_proxy_url() if use_proxy else None
        expected_proxy_ips: set[str] = set()
        if use_proxy and proxy_url:
            proxy_host = urlparse(proxy_url).hostname
            if proxy_host:
                try:
                    expected_proxy_ips = {
                        info[4][0] for info in socket.getaddrinfo(proxy_host, None) if info[4]
                    }
                except OSError as exc:
                    raise HTTPException(
                        503, "Egress enforcement proxy hostname could not be resolved."
                    ) from exc
        client_kwargs: dict = {
            "timeout": 10,
            "follow_redirects": False,
            "limits": httpx.Limits(max_keepalive_connections=0),
        }
        if use_proxy:
            client_kwargs["proxy"] = proxy_url
            client_kwargs["trust_env"] = False
        async with httpx.AsyncClient(**client_kwargs) as c:
            async with c.stream("GET", f"https://{d}/.well-known/pentest-verify.txt") as resp:
                stream = resp.extensions.get("network_stream")
                peer = (
                    stream.get_extra_info("peername")
                    if stream is not None and hasattr(stream, "get_extra_info")
                    else None
                )
                if not isinstance(peer, tuple) or not peer:
                    raise HTTPException(400, "Unable to verify connection peer IP.")
                peer_ip = str(peer[0])
                if use_proxy:
                    if not expected_proxy_ips or peer_ip not in expected_proxy_ips:
                        raise HTTPException(400, "Connection did not route through approved egress proxy.")
                else:
                    if _is_blocked_ip(peer_ip) or peer_ip not in allowed_ips:
                        raise HTTPException(400, "Connection peer IP is not an approved public address.")
                if resp.status_code == 200:
                    chunks = []
                    total = 0
                    async for chunk in resp.aiter_bytes():
                        total += len(chunk)
                        if total > 4096:
                            raise HTTPException(400, "Verification file exceeds maximum allowed size.")
                        chunks.append(chunk)
                    body_text = b"".join(chunks).decode("utf-8", errors="ignore")
                    if token in body_text:
                        VERIFIED.add(d)
                        return {"domain": d, "verified": True, "method": "file"}
    except HTTPException:
        raise
    except httpx.HTTPError:
        raise HTTPException(502, "Verification target could not be reached.")
    return {"domain": d, "verified": False,
            "note": "Not found yet — DNS can take a few minutes to propagate. "
                    "Confirm the record/file matches exactly, then retry."}


# --- gated scan -------------------------------------------------------------

async def _run_scan(scan_id: str, domain: str, out_of_scope: list[str],
                    active: bool):
    async with _scan_lock:  # tool has a single global scope; run one at a time
        scan_state = SCANS[scan_id]
        try:
            scan_state["status"] = "running"
            scan_state["logs"].append(f"> target: {domain}")
            P.set_scope(f"web-{domain}", in_scope=[domain],
                        out_of_scope=out_of_scope)
            target = f"https://{domain}"

            async def progress_cb(event: str, data: dict):
                step_id = data.get("step")
                msg = data.get("message")
                if msg:
                    scan_state["logs"].append(f"> {msg}")
                if "routes_discovered" in data:
                    scan_state["routes_discovered"] = data["routes_discovered"]
                for st in scan_state["steps"]:
                    if st["id"] == step_id:
                        if event == "step_start":
                            st["status"] = "running"
                        elif event == "step_done":
                            st["status"] = data.get("status", "completed")
                            st["detail"] = msg
                scan_state["progress"] = _calculate_progress(
                    scan_state["steps"], scan_state["status"]
                )

            await asyncio.wait_for(
                P.run_full_recon(
                    target, active_scan=active, progress_cb=progress_cb
                ),
                timeout=SCAN_TIMEOUT_SECONDS,
            )

            # Step 5: Compiling report
            for st in scan_state["steps"]:
                if st["id"] == "compiling_report":
                    st["status"] = "running"
            scan_state["logs"].append("> Compiling security report")
            scan_state["progress"] = _calculate_progress(
                scan_state["steps"], scan_state["status"]
            )

            report = P.generate_report(target)
            rows = P.latest_by_tool(target, "full_recon", 1)
            summary = rows[0]["parsed"] if rows else {}

            structured_findings = _extract_structured_findings(summary, target)

            # Optional plain-English enrichment via explainer
            if os.getenv("ANTHROPIC_API_KEY") and summary:
                try:
                    import explainer
                    explained = await asyncio.to_thread(
                        explainer.explain_report, summary)
                    if isinstance(explained, list) and explained:
                        # Merge explained items if they don't duplicate
                        existing_titles = {f["title"] for f in structured_findings}
                        for item in explained:
                            if isinstance(item, dict) and item.get("title") not in existing_titles:
                                structured_findings.append({
                                    "title": item.get("title", "Finding"),
                                    "severity": item.get("severity", "Medium"),
                                    "affected_url": item.get("affected_url") or target,
                                    "what": item.get("what", ""),
                                    "why": item.get("why", ""),
                                    "fix": item.get("fix", ""),
                                    "evidence": item.get("evidence"),
                                })
                except Exception as e:  # noqa: BLE001
                    scan_state["logs"].append(f"> Explainer skipped: {e}")

            # Tally check statuses
            check_results = summary.get("check_results") or {}
            checks_completed = sum(1 for v in check_results.values() if v == "completed")
            checks_failed = sum(1 for v in check_results.values() if v == "failed")
            checks_skipped = sum(1 for v in check_results.values() if v == "skipped")

            # Tally routes
            content_routes = [
                c.get("path") or c.get("url")
                for c in (summary.get("content") or [])
                if isinstance(c, dict) and (c.get("path") or c.get("url"))
            ]
            endpoint_routes = [u for u in (summary.get("endpoints") or []) if isinstance(u, str)]
            all_routes = sorted(set(content_routes) | set(endpoint_routes))

            # Tally severities
            sev_counts = {"critical": 0, "high": 0, "medium": 0, "low": 0, "info": 0}
            for f in structured_findings:
                sev_key = _normalize_severity(f.get("severity"))
                sev_counts[sev_key] = sev_counts.get(sev_key, 0) + 1

            for st in scan_state["steps"]:
                if st["id"] == "compiling_report":
                    st["status"] = "completed"
                    checks_completed += 1

            final_status = "incomplete" if checks_failed > 0 else "done"
            posture = _compute_posture(
                final_status, sev_counts, checks_failed, checks_completed
            )

            scan_state.update(
                status=final_status,
                progress=100 if final_status == "done" else _calculate_progress(scan_state["steps"], final_status),
                report=report.get("markdown"),
                explained=structured_findings,
                findings=structured_findings,
                severity_counts=sev_counts,
                checks_completed=checks_completed,
                checks_failed=checks_failed,
                checks_skipped=checks_skipped,
                routes_discovered=len(all_routes),
                routes_list=all_routes[:200],
                posture=posture,
                timestamp=datetime.now(timezone.utc).isoformat(),
            )
            scan_state["logs"].append(f"> Scan finished ({final_status})")
        except Exception as e:  # noqa: BLE001
            for st in scan_state["steps"]:
                if st["status"] == "running":
                    st["status"] = "failed"
                    st["detail"] = str(e)
            scan_state.update(
                status="error",
                error=str(e),
                posture="Scan failed",
                timestamp=datetime.now(timezone.utc).isoformat(),
            )
            scan_state["logs"].append(f"> Scan failed: {e}")


@app.post("/scan")
async def scan(body: ScanIn, request: Request):
    _enforce_rate_limit(request)
    _check_egress_ready()
    d = _validate_public_domain(_domain(body.domain))
    active_count = sum(1 for s in SCANS.values() if s["status"] in ("queued", "running"))
    if active_count >= MAX_QUEUED_SCANS:
        raise HTTPException(429, "Too many scans in progress. Please try again later.")
    if d not in VERIFIED:
        raise HTTPException(
            403, "Domain not verified. Prove ownership via /verify/start + "
                 "/verify/check before scanning. This is required — scanning a "
                 "domain you don't control is unauthorized.")
    scan_id = uuid.uuid4().hex[:12]
    scan_token = secrets.token_urlsafe(24)
    scan_token_hash = hashlib.sha256(scan_token.encode("utf-8")).hexdigest()
    SCANS[scan_id] = {
        "scan_id": scan_id,
        "_token_hash": scan_token_hash,
        "status": "queued",
        "domain": d,
        "out_of_scope": body.out_of_scope,
        "progress": 0,
        "steps": _initial_steps(),
        "logs": [f"> Queued scan for {d}"],
        "routes_discovered": 0,
        "routes_list": [],
        "checks_completed": 0,
        "checks_failed": 0,
        "checks_skipped": 0,
        "findings": [],
        "explained": [],
        "severity_counts": {"critical": 0, "high": 0, "medium": 0, "low": 0, "info": 0},
        "posture": "Scan incomplete",
        "report": None,
        "error": None,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    asyncio.create_task(_run_scan(scan_id, d, body.out_of_scope,
                                   body.active_scan))
    return {"scan_id": scan_id, "status": "queued", "scan_token": scan_token}


def _authorize_scan_access(scan_id: str, request: Request) -> dict:
    token = request.headers.get("X-Scan-Token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.lower().startswith("bearer "):
            token = auth[7:].strip()
    if not token:
        raise HTTPException(401, "Missing scan authorization token.")
    s = SCANS.get(scan_id)
    if not s:
        raise HTTPException(404, "Unknown scan id.")
    expected_hash = s.get("_token_hash", "")
    provided_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
    if not expected_hash or not hmac.compare_digest(provided_hash, expected_hash):
        raise HTTPException(403, "Invalid scan authorization token.")
    return s


@app.get("/scan/{scan_id}")
def scan_status(scan_id: str, request: Request):
    s = _authorize_scan_access(scan_id, request)
    return {k: v for k, v in s.items() if k != "_token_hash"}


@app.get("/scan/{scan_id}/export")
def export_report(scan_id: str, request: Request):
    s = _authorize_scan_access(scan_id, request)
    if s["status"] in ("queued", "running"):
        raise HTTPException(409, "Scan is still in progress. Export is available after completion.")
    return {
        "scan_id": scan_id,
        "target": s["domain"],
        "timestamp": s.get("timestamp"),
        "status": s["status"],
        "posture": s.get("posture"),
        "checks": {
            "completed": s.get("checks_completed", 0),
            "failed": s.get("checks_failed", 0),
            "skipped": s.get("checks_skipped", 0),
        },
        "routes_discovered": s.get("routes_discovered", 0),
        "routes": s.get("routes_list", []),
        "severity_counts": s.get("severity_counts", {}),
        "findings": s.get("findings", []),
        "markdown": s.get("report"),
    }
