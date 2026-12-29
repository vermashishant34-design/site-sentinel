# FirstPass Architecture

## 1. System Overview

FirstPass consists of a **React + TanStack Start** frontend (`src/`) and a **FastAPI** backend (`backend/backend.py`) that orchestrates security reconnaissance and vulnerability checks via `backend/pentest_recon.py`.

```mermaid
flowchart LR
    U[User Browser] -->|HTTP :5173 / :3000| FE[Frontend UI]
    FE -->|Proxy /verify & /scan| BE[FastAPI Backend :8000]
    BE -->|DNS TXT / .well-known| VER[Domain Verification]
    BE -->|Async Queue + Lock| ENG[pentest_recon.py]
    ENG -->|Step Events & Logs| BE
    ENG -->|Recon Summary| EXP[explainer.py - Optional]
    BE -->|JSON Status & Export| FE
```

## 2. Scan Lifecycle

1. **Verification (`POST /verify/start`, `POST /verify/check`)**:
   - Validates the domain against SSRF rules (`_validate_public_domain`).
   - Issues a random `pentest-verify=<hex>` token and checks either `_pentest-verify.<domain>` TXT or `https://<domain>/.well-known/pentest-verify.txt` (`follow_redirects=False`).
2. **Scan Initiation (`POST /scan`)**:
   - Enforces rate limiting, domain verification (`VERIFIED`), and `MAX_QUEUED_SCANS`.
   - Queues `_run_scan` in the background, serialized by `_scan_lock` and bounded by `SCAN_TIMEOUT_SECONDS`.
3. **Execution (`pentest_recon.run_full_recon`)**:
   - Runs 4 recon/check phases (`resolving_domain`, `crawling_routes`, `exposed_secrets`, `access_control`) and emits `step_start` / `step_done` events via `progress_cb`.
4. **Report Compilation & Export (`GET /scan/{id}`, `GET /scan/{id}/export`)**:
   - Extracts structured findings, computes `severity_counts` and `posture`, and optionally enriches with `explainer.py` if `ANTHROPIC_API_KEY` is set.

## 3. Docker Deployment Architecture

- `backend/Dockerfile`: Python 3.13-slim image running `uvicorn backend:app` as non-root `appuser` with `/health` check.
- `Dockerfile.frontend`: Multi-stage Node 20-alpine build running Nitro (`node .output/server/index.mjs`) as non-root `appuser`.
- `docker-compose.yml`: Connects `frontend` and `backend` on an isolated `firstpass-net` bridge network.
