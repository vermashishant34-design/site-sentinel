# FirstPass — Interview & Architecture Notes

## 1. Architecture Summary

FirstPass is a full-stack website vulnerability assessment platform:

- **Frontend**: React 19, TypeScript, TanStack Start/Router, Tailwind CSS v4.
- **Backend**: FastAPI + Uvicorn (`backend/backend.py`) orchestrating `backend/pentest_recon.py`.
- **Communication**: Frontend polls `GET /scan/{scan_id}` every 1.5s for real-time step statuses, logs, route counts, and final report data.

## 2. Key Security Controls Implemented

- **SSRF Prevention (`_validate_public_domain`)**: Blocks literal IPs, `localhost`, `.local`/`.internal` hostnames, non-HTTP(S) schemes, and resolves DNS via `socket.getaddrinfo` to reject private, loopback, link-local (`169.254.169.254`), multicast, and reserved IPv4/IPv6 addresses.
- **Domain Ownership Verification**: `POST /scan` returns `403` unless the domain passed `/verify/start` + `/verify/check` (DNS TXT or `.well-known` file with `follow_redirects=False`).
- **Resource & API Protection**: Per-IP sliding-window rate limiter, `MAX_QUEUED_SCANS` cap, `SCAN_TIMEOUT_SECONDS` execution timeout, and HTTP security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cache-Control: no-store`).

## 3. Common Interview Questions & Answers

**Q: How does FirstPass prevent SSRF?**
A: It validates URL schemes (HTTP/HTTPS only), rejects literal IP addresses and internal hostnames, resolves DNS before connecting, and checks every resolved IPv4/IPv6 address against `ipaddress` private/loopback/link-local/reserved ranges. Verification HTTP requests also disable redirects (`follow_redirects=False`).

**Q: How is security posture calculated?**
A: Deterministically on the backend from actual scan results: `Scan failed` on error, `Scan incomplete` if any check failed, then `Critical issues found`, `High-risk issues found`, `Issues requiring attention` (medium/low), or `No issues detected in completed checks`.

**Q: Why use non-root users and multi-stage builds in Docker?**
A: Multi-stage builds keep build tools (`npm ci`, TypeScript compiler) out of the final runtime image, reducing image size and attack surface. Running as `appuser` ensures a compromised process does not have root privileges inside the container.

## 4. Resume Bullet Points

- Built **FirstPass**, a full-stack website vulnerability assessment platform using **React, TypeScript, and FastAPI**, implementing mandatory DNS TXT / `.well-known` domain ownership verification and real-time scan progress tracking.
- Engineered **SSRF defenses** (DNS resolution validation, private/link-local/metadata IP blocking, redirect disabling), per-IP rate limiting, scan timeouts, and HTTP security headers.
- Containerized frontend and backend services with **multi-stage Dockerfiles** running as non-root users, health checks, and a **GitHub Actions CI** pipeline for linting, unit/integration testing, and image builds.
