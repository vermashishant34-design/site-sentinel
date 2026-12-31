# FirstPass

**Automated security scanning for people who ship websites but never hire a security person.**

![React](https://img.shields.io/badge/React-19-20232A?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript)
![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688?style=flat-square&logo=fastapi)
![Python](https://img.shields.io/badge/Python-3.13-3776AB?style=flat-square&logo=python)

FirstPass is a website vulnerability assessment platform designed to help developers, freelancers, solo founders, and small teams identify common website security issues and understand how to fix them without needing dedicated security expertise.

---

## Overview

Modern web applications are often shipped quickly by small teams without dedicated security engineers. FirstPass provides a guided workflow to verify domain ownership, run automated reconnaissance and security checks against authorized targets, and review prioritized, plain-English findings with actionable remediation guidance.

## Key Features

- **Mandatory Domain Ownership Verification**: Requires proving control of a target domain via a DNS TXT record (`_pentest-verify.<domain>`) or a well-known HTTP file (`/.well-known/pentest-verify.txt`) before `POST /scan` will execute.
- **Per-Scan Token Authorization**: `POST /scan` issues a random `scan_token` (stored as a SHA-256 hash); `GET /scan/{scan_id}` and `GET /scan/{scan_id}/export` require a valid `X-Scan-Token` or `Authorization: Bearer` header.
- **Out-of-Scope Path Exclusion**: Allows users to specify paths or route patterns (one per line) to exclude from scanning.
- **Live Step-by-Step Scan Progress**: Tracks real backend execution across five stages (`Resolving domain`, `Crawling public routes`, `Testing for exposed secrets`, `Checking access control`, and `Compiling report`) with live logs and route discovery counts.
- **Transparent Security Posture & Coverage**: Calculates posture deterministically from actual scan results (`Critical issues found`, `High-risk issues found`, `Issues requiring attention`, `No issues detected in completed checks`, `Scan incomplete`, or `Scan failed`) alongside exact completed, failed, and skipped check counts.
- **JSON Report Export**: Downloads structured scan results (target, timestamp, status, posture, check counts, discovered routes, severity counts, and findings) via `GET /scan/{scan_id}/export`.

## Reconnaissance & Security Checks

`backend/pentest_recon.py` registers **41** `@mcp.tool()` functions. In the web application (`backend/backend.py`), `run_full_recon` orchestrates the active scan pipeline:

| Category | Count | Implementation Status | Examples |
|---|---:|---|---|
| **In-process Python HTTP/DNS checks** | 12 | Implemented & functional | `dns_records`, `security_headers`, `js_analysis`, `param_discovery`, `injection_scan`, `xss_scan`, `idor_helper`, `verify_auth`, `graphql_scan`, `oob_scan`, `tech_fingerprint`, `probe_live_hosts` |
| **Orchestration, scope, auth & history helpers** | 15 | Implemented & functional | `run_full_recon`, `generate_report`, `set_scope`, `get_scope`, `configure_limits`, `set_auth`, `auth_status`, `clear_auth_session`, `analyze_attack_surface`, `next_step`, `list_hypotheses`, `update_hypothesis`, `diff_last_run`, `scan_history`, `get_scan_record` |
| **External CLI wrappers** | 12 | Conditionally available / **disabled when `REQUIRE_EGRESS_PROXY=true`** | `subdomain_enum`, `port_scan`, `content_discovery`, `vhost_discovery`, `nuclei_scan`, `cms_scan`, `dast_scan`, `custom_template_scan`, `wayback_urls`, `whois_lookup`, `verify_xss`, `verify_endpoint` |
| **Raw TCP / TLS socket checks** | 2 | **Disabled when `REQUIRE_EGRESS_PROXY=true`** | `tls_check` (uses `tls_cert` raw `socket.create_connection`), `tool_status` |

> **Note**: When `REQUIRE_EGRESS_PROXY=true` (the default in Docker Compose and Render), `run_cmd()` enforces a strict default-deny allowlist (`_ALLOWED_PROXY_SUBPROCESSES`) and `tls_cert()` raises `RuntimeError` so raw sockets and non-proxy-aware CLI tools cannot bypass Squid.

## Security Protections Implemented

- **SSRF Protection**: `_resolve_public_ips()` blocks literal IP addresses, `localhost`, `metadata.google.internal`, `.local`/`.internal`/`.localhost` hostnames, non-HTTP(S) schemes, and resolves `A`/`AAAA` records via Unbound (`DNS_RESOLVER_HOST`), rejecting private, loopback, link-local (`169.254.0.0/16`), multicast, reserved, and IPv4-mapped IPv6 (`::ffff:127.0.0.1`) addresses.
- **Egress Proxy & DNS Isolation (Docker Compose)**:
  - `backend` is attached only to internal Docker networks (`backend-proxy` and `frontend-backend`, both `internal: true`) with no published host port.
  - `egress-proxy` (`ubuntu/squid:5.2-22.04_beta`) filters outbound HTTP/HTTPS on ports `80`/`443` and denies RFC1918, loopback, link-local/metadata, and reserved ranges via `squid/squid.conf`.
  - `dns-resolver` (`mvance/unbound:1.22.0`) at `172.24.0.53` handles DNS queries for `backend` and `egress-proxy`, stripping private address responses.
- **Redirect & Response Controls**: All `httpx.AsyncClient` instances set `follow_redirects=False`; `verify_check()` disables keep-alive connection pooling, enforces a `4096`-byte streaming limit, and verifies the connected `network_stream` `peername` against the expected proxy IP.
- **Fail-Closed Proxy Validation**: `backend/proxy_config.py` validates `EGRESS_PROXY_URL` (scheme, hostname, explicit port, no credentials/query/fragment/path) and returns `503` if missing, malformed, or unreachable.
- **API Hardening**: Per-IP sliding-window rate limiting (`429`), `MAX_QUEUED_SCANS` cap, `SCAN_TIMEOUT_SECONDS` execution timeout, and security response headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`).

## Architecture

```mermaid
flowchart LR
    U[User Browser] -->|127.0.0.1:3000| FE[Frontend :3000]
    FE -->|frontend-backend internal| BE[FastAPI Backend :8000]
    BE -->|backend-proxy internal| DNS[Unbound DNS :53]
    BE -->|backend-proxy internal| SQ[Squid Egress Proxy :3128]
    SQ -->|firstpass-egress| EXT[Public Internet]
    DNS -->|firstpass-egress| UP[Upstream DNS 1.1.1.1 / 9.9.9.9]
```

- **Frontend**: React 19, TypeScript, TanStack Start/Router, Tailwind CSS v4, Nitro (`src/server.ts` forwards `/verify/*` and `/scan*` to `BACKEND_INTERNAL_URL` in production).
- **Backend**: Python 3.13, FastAPI, Uvicorn, HTTPX, dnspython, BeautifulSoup4.
- **CI**: GitHub Actions (`.github/workflows/ci.yml`) runs frontend lint/build, backend `unittest`, and `docker compose config -q` / `docker compose build`.

## Installation and Local Development

### Option 1: Docker Compose (Recommended)

```bash
cp .env.example .env
docker compose up -d --build
docker compose ps
```

Access the UI at `http://127.0.0.1:3000`.

### Option 2: Local Development (Without Docker)

```bash
# 1. Frontend
npm install
npm run dev

# 2. Backend (in a separate terminal)
cd backend
python3 -m venv venv
./venv/bin/pip install -r requirements.txt
./venv/bin/uvicorn backend:app --reload
```

In local non-Docker mode (`REQUIRE_EGRESS_PROXY=false` by default), the Vite dev server (`:5173`) proxies `/verify` and `/scan` to `http://localhost:8000`.

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `REQUIRE_EGRESS_PROXY` | `false` (`true` in Docker/Render) | Enforces explicit proxy usage, Unbound DNS, and disables raw TCP / non-proxy subprocesses |
| `EGRESS_PROXY_URL` | `http://egress-proxy:3128` | Explicit HTTP/HTTPS proxy URL |
| `DNS_RESOLVER_HOST` | `172.24.0.53` | Unbound DNS resolver IP or service hostname |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:3000` | Comma-separated allowed CORS origins |
| `RATE_LIMIT_PER_MINUTE` | `30` | Per-IP API rate limit |
| `MAX_QUEUED_SCANS` | `10` | Maximum concurrent/queued scans |
| `SCAN_TIMEOUT_SECONDS` | `300` | Maximum scan execution duration |
| `ANTHROPIC_API_KEY` | *(empty)* | Optional key for `backend/explainer.py` plain-English enrichment |

## Testing

```bash
# Backend unit & integration tests (mocked DNS/HTTP/recon)
backend/venv/bin/python -m unittest discover -s backend -p 'test_*.py' -v

# Frontend lint & production build
npm run lint
npm run build

# Docker Compose validation
docker compose config -q
```

## Current Project Status & Limitations

- **Working**: Domain verification, per-scan token authorization, live step progress, deterministic posture & severity/coverage cards, JSON export, SSRF/proxy/DNS hardening, Docker Compose isolation, and 20 backend unit/integration tests.
- **Partially Implemented / Disabled under Proxy Policy**: External CLI recon tools (`nuclei`, `nmap`, `subfinder`, etc.) and raw TCP `tls_cert` are disabled when `REQUIRE_EGRESS_PROXY=true`.
- **In-Memory Storage**: `VERIFY_TOKENS`, `VERIFIED`, and `SCANS` are stored in-memory and reset on backend restart.
- **Render Deployment**: `render.yaml` Blueprint is prepared for paid Render Private Services (`plan: starter`), but has **not** been deployed or runtime-tested on live Render infrastructure. Unlike local Docker `internal: true` networks, Render Private Services share a private network without host-level firewall egress isolation.
- **DNS Rebinding**: `dns-resolver` and `egress-proxy` perform separate DNS lookups; Squid's `blocked_dst` ACL is the connection-time boundary.

## Disclaimer

FirstPass is intended strictly for authorized security testing and educational use. You are solely responsible for obtaining explicit permission before scanning any domain.

## License

No license file is currently present in this repository.
