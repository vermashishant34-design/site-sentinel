# Testing & Verification Guide

## 1. Testing Frameworks

- **Backend**: Python `unittest` with FastAPI `TestClient` (`backend/test_backend.py`).
- **Frontend**: ESLint (`npm run lint`) and Vite/TanStack Start production build (`npm run build`).
- **Containers**: `docker compose config -q` and `docker compose build`.

## 2. Running Automated Tests

### Backend Unit & Integration Tests

```bash
cd backend
./venv/bin/python -m unittest test_backend.py -v
```

Covered scenarios (using mocked `pentest_recon` and `socket.getaddrinfo` — no external targets):

- `test_health_and_security_headers`: Verifies `/health` returns `200` and security headers (`X-Content-Type-Options`, `X-Frame-Options`).
- `test_ssrf_blocks_localhost_and_private_ips`: Verifies `localhost`, `127.0.0.1`, `169.254.169.254`, `10.0.0.1`, `internal.local`, and `file://` are rejected with `400`.
- `test_ssrf_blocks_dns_resolving_to_private_ip`: Verifies DNS resolution to `127.0.0.1` is blocked with `400`.
- `test_scan_requires_domain_verification`: Verifies unverified domains receive `403 Forbidden`.
- `test_unknown_scan_returns_404`: Verifies unknown scan IDs return `404`.
- `test_export_blocked_while_running`: Verifies `/scan/{id}/export` returns `409 Conflict` while a scan is running.
- `test_posture_calculation_variants`: Verifies all 6 posture states (`Scan failed`, `Scan incomplete`, `Critical issues found`, `High-risk issues found`, `Issues requiring attention`, `No issues detected in completed checks`).
- `test_progress_never_100_until_done`: Verifies progress is capped below `100` while `status == "running"`.
- `test_full_scan_with_critical_findings_and_export`: Verifies end-to-end scan state, step updates, severity counts, route counts, and JSON export.

### Frontend Lint & Build

```bash
npm run lint
npm run build
```

## 3. Manual Testing Checklist

1. Submit an unverified domain → confirm verification token instructions appear.
2. Submit `127.0.0.1` or `169.254.169.254` → confirm `400` error is displayed.
3. Start a verified scan → confirm steps transition `pending` → `running` → `completed` and progress never hits `100%` before completion.
4. Click `Export report` after completion → confirm JSON file downloads with target, timestamp, checks, routes, and findings.
