# FirstPass

**Automated security scanning for people who ship websites but never hire a security person.**

![React](https://img.shields.io/badge/React-19-20232A?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript)
![FastAPI](https://img.shields.io/badge/FastAPI-0.110+-009688?style=flat-square&logo=fastapi)
![Python](https://img.shields.io/badge/Python-3.13-3776AB?style=flat-square&logo=python)

FirstPass is a website security scanning platform designed to help developers, freelancers, solo founders, and small teams identify common website security issues and understand how to fix them without needing advanced cybersecurity knowledge.

---

## Overview

Modern web applications are often shipped quickly by small teams or solo builders who do not have dedicated security engineers. FirstPass provides a guided workflow to verify domain control, run automated reconnaissance and vulnerability checks against public-facing targets, and review prioritized, plain-English findings with actionable remediation guidance.

## Why FirstPass?

- **Security tools are often noisy**: Raw scanner output is difficult to interpret without security expertise.
- **Unauthorized scanning is risky**: Running active checks without verifying domain control creates legal and operational liability.
- **Visibility gaps**: Teams need a clear view of what checks ran, what failed or was skipped, and what routes were actually tested before trusting a report.

## Key Features

- **Mandatory Domain Ownership Verification**: Requires proving control of a target domain via a DNS TXT record (`_pentest-verify.<domain>`) or a well-known HTTP file (`/.well-known/pentest-verify.txt`) before `POST /scan` will execute.
- **Out-of-Scope Path Exclusion**: Allows users to specify paths or route patterns (one per line) to exclude from scanning.
- **Live Step-by-Step Scan Progress**: Tracks real backend execution across five stages (`Resolving domain`, `Crawling public routes`, `Testing for exposed secrets`, `Checking access control`, and `Compiling report`) with live logs and route discovery counts.
- **Multi-Phase Security Checks**: Orchestrates subdomain enumeration, live host probing, port scanning, content discovery, JavaScript secret/endpoint analysis, technology fingerprinting, HTTP security header checks, Nuclei template scanning, and optional active XSS/injection candidate checks.
- **Transparent Security Posture & Coverage**: Calculates posture deterministically from actual scan results (`Critical issues found`, `High-risk issues found`, `Issues requiring attention`, `No issues detected in completed checks`, `Scan incomplete`, or `Scan failed`) alongside exact completed, failed, and skipped check counts.
- **Plain-English Findings & JSON Export**: Presents each finding with severity, affected URL, explanation, remediation steps, and collected evidence, with a downloadable JSON report via `GET /scan/{scan_id}/export`.

## How It Works

1. **Domain Verification**: The user enters a target domain. If the domain is not yet verified, FirstPass issues a verification token via `POST /verify/start` and checks for the DNS TXT record or well-known file via `POST /verify/check` (without following external redirects).
2. **Security Scan Initiation**: Once verified, `POST /scan` queues the scan and returns a `scan_id`.
3. **Scanning and Analysis**: The FastAPI backend runs `run_full_recon` in `backend/pentest_recon.py`, emitting real-time step statuses, logs, and discovered route counts.
4. **Finding Identification**: The backend extracts structured findings from confirmed XSS candidates, Nuclei results, exposed JS/deep secrets, and missing HTTP security headers, optionally enriching them with `backend/explainer.py` when `ANTHROPIC_API_KEY` is configured.
5. **Report Generation**: `generate_report` compiles the markdown writeup and structured summary, and the frontend polls `GET /scan/{scan_id}` until completion.
6. **Recommended Remediation**: The report view displays the calculated security posture, severity breakdown, check coverage, and prioritized finding cards, with JSON export available after scan completion.

## Technology Stack

| Layer                   | Technologies                                                                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **Frontend**            | React 19, TypeScript, TanStack Start, TanStack Router, TanStack Query, Tailwind CSS v4, Lucide React, GSAP                              |
| **Backend**             | Python 3.13, FastAPI, Uvicorn, Pydantic, HTTPX, dnspython, python-dotenv                                                                |
| **Security & Scanning** | `pentest_recon.py` (custom recon & active check orchestrator), BeautifulSoup4, Playwright, Anthropic SDK (optional finding explanation) |
| **Storage**             | In-memory Python dictionaries (`VERIFY_TOKENS`, `VERIFIED`, `SCANS`) in `backend/backend.py`                                            |
| **Development Tools**   | Vite, ESLint, Prettier, `unittest` + FastAPI `TestClient`                                                                               |

## Project Architecture

```mermaid
flowchart LR
    U[User Browser] -->|React / TanStack Start| FE[Frontend UI :5173]
    FE -->|Vite Proxy /verify & /scan| BE[FastAPI Backend :8000]
    BE -->|POST /verify/start & /verify/check| DNS[DNS TXT / .well-known Check]
    BE -->|POST /scan| LOCK[Async Scan Lock & Queue]
    LOCK -->|run_full_recon| RECON[pentest_recon.py]
    RECON -->|Step Events & Logs| BE
    RECON -->|Summary & Markdown| EXP[explainer.py - Optional]
    BE -->|GET /scan/id & /export| FE
```

## Installation and Local Development

### Prerequisites

- Node.js (v20+ recommended) and `npm`
- Python 3.13+

### 1. Clone the Repository

```bash
git clone <repository-url>
cd site-sentinel
```

### 2. Install Frontend Dependencies

```bash
npm install
```

### 3. Set Up Backend Virtual Environment & Dependencies

```bash
cd backend
python3 -m venv venv
./venv/bin/pip install -r requirements.txt
cd ..
```

### 4. Start the Backend

```bash
cd backend
./venv/bin/uvicorn backend:app --reload
```

The FastAPI server listens on `http://localhost:8000`.

### 5. Start the Frontend

In a separate terminal from the repository root:

```bash
npm run dev
```

The frontend dev server runs on `http://localhost:5173` and proxies `/verify` and `/scan` requests to `http://localhost:8000` (configured in `vite.config.ts`).

### Running Tests and Production Build

```bash
# Backend unit and integration tests
cd backend && ./venv/bin/python -m unittest test_backend.py -v

# Frontend production build
npm run build
```

## Environment Configuration

The backend loads environment variables from `.env` via `python-dotenv` if present.

| Variable            | Required | Description                                                                                                                                                                                |
| ------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ANTHROPIC_API_KEY` | No       | Optional API key used by `backend/explainer.py` to generate additional plain-English finding explanations. When unset, structured findings are still extracted directly from scan results. |

Never commit `.env` files or real API keys to version control.

## Security and Authorization

- **Domain-Control Verification**: FirstPass enforces domain verification before allowing any scan (`POST /scan` returns `403 Forbidden` for unverified domains). Verification checks either a `_pentest-verify.<domain>` DNS TXT record or `https://<domain>/.well-known/pentest-verify.txt` with redirects disabled (`follow_redirects=False`).
- **Control vs. Legal Authorization**: Proving technical control over a domain is not a substitute for legal authorization. Users must ensure they own the target or have explicit written permission from the asset owner before running scans.

## Current Project Status

- **Implemented**:
  - Domain verification flow (`/verify/start`, `/verify/check`)
  - Gated scan execution (`POST /scan`, `GET /scan/{scan_id}`)
  - Real-time step progress tracking, live logs, and route discovery counts
  - Deterministic security posture calculation and severity/coverage cards
  - Empty states for clean and incomplete scans
  - JSON report export (`GET /scan/{scan_id}/export`)
  - Backend unit/integration test suite (`backend/test_backend.py`)
- **In Progress**:
  - Persistent database storage (currently uses in-memory stores in `backend/backend.py`)
- **Planned**:
  - User authentication and scan history persistence
  - Scheduled recurring scans

## Screenshots

| Scan Configuration        | Live Scan Progress                | Security Report                   |
| ------------------------- | --------------------------------- | --------------------------------- |
| ![Scan Form](v2-form.png) | ![Live Scanning](v2-scanning.png) | ![Security Report](v2-report.png) |

## Future Improvements

- Replace in-memory `SCANS` and `VERIFIED` stores with a persistent database (e.g., PostgreSQL or SQLite).
- Add user accounts and team workspaces for managing multiple verified domains.
- Support PDF and Markdown report downloads alongside JSON export.

## Disclaimer

FirstPass is intended strictly for authorized security testing and educational use. You are solely responsible for obtaining proper authorization before scanning any domain or web application. The authors and contributors are not liable for any misuse or damage caused by unauthorized scanning.

## License

No license file is currently present in this repository.
