# FirstPass Testing & Verification Guide

This document records the automated and manual verification of **FirstPass** based on actual test runs in this repository.

## 1. Testing Environment & Prerequisites

- **Backend**: Python 3.13.5 (`backend/venv/bin/python`), `unittest`, FastAPI `TestClient` (`backend/test_backend.py`)
- **Frontend**: Node.js, `npm run lint` (`eslint .`), `npm run build` (`vite build`)
- **Containers**: Docker Compose (`docker compose config -q`)

## 2. Commands to Execute Tests

```bash
# Backend unit & integration tests (mocked DNS/HTTP/recon)
backend/venv/bin/python -m unittest discover -s backend -p 'test_*.py' -v

# Python compilation check
backend/venv/bin/python -m py_compile backend/backend.py backend/pentest_recon.py backend/proxy_config.py backend/explainer.py backend/test_backend.py

# Frontend lint & production build
npm run lint
npm run build

# Docker Compose configuration validation
docker compose config -q
```

## 3. Automated Backend Test Results (`backend/test_backend.py`)

**Result**: **20/20 passed**, 0 failed, 0 skipped.

| Test Name | Category | Observed HTTP Status / Outcome |
|---|---|---|
| `test_health_and_security_headers` | API / Headers | `200 OK` (`/health`, `nosniff`, `DENY`) |
| `test_scan_requires_domain_verification` | Authorization | `403 Forbidden` |
| `test_scan_access_requires_valid_token` | Auth / Export | `401 Unauthorized` (missing), `403 Forbidden` (invalid), `200 OK` (valid) |
| `test_unknown_scan_returns_404` | API | `404 Not Found` |
| `test_export_blocked_while_running` | Export | `409 Conflict` |
| `test_ssrf_blocks_localhost_and_private_ips` | SSRF | `400 Bad Request` (`127.0.0.1`, `::1`, `::ffff:127.0.0.1`, `169.254.169.254`, `10.0.0.1`, `fd00::1`, `metadata.google.internal`, `ftp://`, `gopher://`, `file://`) |
| `test_ssrf_blocks_dns_resolving_to_private_ip` | SSRF | `400 Bad Request` |
| `test_ssrf_blocks_dns_rebinding_during_verify_check` | SSRF / TOCTOU | `400 Bad Request` |
| `test_public_domain_allowed_for_verify_start` | Verification | `200 OK` |
| `test_verify_check_does_not_follow_redirects_or_leak_timeout` | Redirects | `200 OK` (`verified: false`, `follow_redirects=False`) |
| `test_verify_check_blocks_unapproved_peer_ip_and_oversized_stream` | Peer IP / Size | `400 Bad Request` (bad peer IP, `>4096` bytes, missing `peername`) |
| `test_verify_check_fails_closed_on_missing_or_malformed_proxy_url` | Proxy Config | `503 Service Unavailable` |
| `test_scan_fails_closed_when_egress_proxy_required_but_missing` | Proxy Config | `503 Service Unavailable` |
| `test_scan_fails_closed_when_egress_proxy_unreachable` | Proxy Health | `503 Service Unavailable` |
| `test_dns_nonameservers_returns_503_and_partial_dns_records_preserved` | DNS | `503 Service Unavailable` + partial `dns_records()` preserved |
| `test_client_fails_closed_without_proxy_url_and_dns_records_reports_errors` | Proxy / DNS | `RuntimeError` + `DNS resolver unavailable` |
| `test_recon_disables_redirects_raw_tcp_and_non_proxy_subprocesses` | Recon Policy | `follow_redirects=False`, `tls_cert` `RuntimeError`, `disabled_by_policy=True` |
| `test_posture_calculation_variants` | Report Logic | All 6 posture states verified |
| `test_progress_never_100_until_done` | Progress Logic | Progress `< 100` while `running`, `100` when `done` |
| `test_full_scan_with_critical_findings_and_export` | Integration | `200 OK` (`/scan/{id}` & `/export`), `Critical issues found` |

## 4. Frontend & Configuration Validation

- **`npm run lint`**: **Passed** (0 errors, 6 `react-refresh/only-export-components` warnings in `src/components/ui/*`).
- **`npm run build`**: **Passed** (client, SSR, and Nitro bundles built cleanly).
- **`docker compose config -q`**: **Passed**.
- **`git diff --check`**: **Passed** (exit code `0`).

## 5. Tests Requiring Live Docker / External Infrastructure (Not Executed in Sandbox)

- Live `docker compose up -d --build` container startup and health checks (`egress-proxy`, `dns-resolver`, `backend`, `frontend`).
- Live Squid `blocked_dst` ACL enforcement (`http://127.0.0.1`, `http://169.254.169.254` returning `403`).
- Live Render Blueprint deployment (`render.yaml`).
