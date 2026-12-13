<div align="center">

<img src="./docs/agentguard-overview.svg" alt="AgentGuard dashboard, API, database schema, and wallet integration overview" width="100%" />

<br />

<a href="#run-it-locally"><img src="https://img.shields.io/badge/Run_the_demo-FF5500?style=for-the-badge&logo=rocket&logoColor=white" alt="Run the demo" /></a>
<a href="https://github.com/MADOUT20/AI-Agent-Firewall-Spend-Limit-Guardrails/actions/workflows/ci.yml"><img src="https://github.com/MADOUT20/AI-Agent-Firewall-Spend-Limit-Guardrails/actions/workflows/ci.yml/badge.svg?branch=main" alt="AgentGuard CI status" /></a>
<a href="#current-integration-status"><img src="https://img.shields.io/badge/Wallet_status-not_connected-596273?style=for-the-badge&logo=ethereum&logoColor=white" alt="Wallet not connected" /></a>
<a href="./rest%20of%20the%20digital%20work.txt"><img src="https://img.shields.io/badge/Teammate_handoff-read-6D5BCE?style=for-the-badge&logo=readthedocs&logoColor=white" alt="Read the teammate handoff" /></a>

<br /><br />

<strong>A spending-guardrail dashboard for AI-agent payment flows.</strong>
<br />
React interface · FastAPI scaffold · SQLAlchemy schema · Solidity vault

<br /><br />

[Overview](#-overview) · [Run locally](#-run-it-locally) · [API](#-api) · [Architecture](#-architecture) · [Handoff](./rest%20of%20the%20digital%20work.txt)

</div>

---

## ✨ Overview

AgentGuard is a hackathon project for putting explicit spending limits and
approval checkpoints around AI-agent payment requests. The repository includes
a dashboard, a Python API and database schema, and a Solidity vault
implementation with Foundry tests.

> [!IMPORTANT]
> **This repository is not connected to a wallet or live blockchain.** The
> wallet, signer, RPC, and contract integration is the next teammate's task.
> No example wallet addresses, balances, vendors, or payment history are
> preloaded. Wallet-dependent API writes return `503` until real integration
> is implemented; they do not claim a simulated payment succeeded.

## 🎛️ What is here

| Area | Included | Current status |
| --- | --- | --- |
| Dashboard | React, Vite, Tailwind, responsive guardrail UI | Runs locally; shows empty/unconfigured wallet state |
| API | FastAPI routes, request schemas, CORS, optional admin-secret check | Read/export scaffold; wallet-dependent writes are intentionally disabled |
| Database | SQLAlchemy models for policy, vault snapshots, destinations, activity, metrics, velocity | SQLite by default; schema is created without sample rows |
| Smart contract | `AgentGuardVault.sol`, deployment script, Foundry test source | Solidity source compiles; Foundry execution requires `forge` |
| Container and CI | Backend Dockerfile and GitHub Actions checks | CI is configured; no image registry or hosting deployment is configured |

## 🏗️ Architecture

```mermaid
flowchart LR
    Browser["React dashboard<br/>Vite · Tailwind"] -->|"GET state / export"| API["FastAPI API<br/>Pydantic schemas"]
    API --> DB[("SQLAlchemy schema<br/>SQLite local · PostgreSQL-ready")]
    Browser -. "Payment controls disabled<br/>until integration" .-> API
    API -. "Next teammate's work" .-> Wallet["Wallet signer / KMS"]
    Wallet -. "After deployment & tests" .-> Vault["AgentGuardVault<br/>EVM network"]
    Vault -. "Confirmed reads / receipts" .-> API
```

The database is an application record and metadata layer—not the authority for
funds or contract policy. Once connected, confirmed contract reads and
transaction receipts must be the source of truth for wallet-dependent state.

## 🚀 Run it locally

### Requirements

- Node.js 18 or newer
- Python 3.11 or newer
- Foundry only if you want to run the Solidity tests

### 1. Start the dashboard

From the repository root:

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually [`http://localhost:5173`](http://localhost:5173)).

### 2. Start the API

In a second terminal:

```bash
cd backend
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
cp .env.example .env
.venv/bin/uvicorn app.main:app --reload
```

The API listens at [`http://127.0.0.1:8000`](http://127.0.0.1:8000). Explore
its OpenAPI page at [`http://127.0.0.1:8000/docs`](http://127.0.0.1:8000/docs).
The local SQLite database file is created on startup, with tables but no
fabricated seed data.

> [!NOTE]
> If `ADMIN_API_SECRET` is set in `backend/.env`, send it in the
> `X-Admin-Secret` header for write endpoints. This demo-grade shared secret
> is not a substitute for production authentication.

### 3. Build and verify

```bash
# Repository root
npm run build
backend/.venv/bin/python -m pytest
backend/.venv/bin/ruff check backend/app backend/tests

# Solidity tests (install Foundry first)
cd contracts
forge test -vvv
```

## 🔌 Current integration status

| Capability | State |
| --- | --- |
| Wallet connection / wallet status | Not implemented |
| Contract RPC reads / transaction signing | Not implemented |
| Policy, allowlist, payment, and pending-resolution writes | Return HTTP `503` until connected |
| Database table creation | Implemented; no sample rows inserted |
| State and audit export reads | Read from the database; empty until real data is written |
| Local PostgreSQL URL support | Driver URL normalization is included; no PostgreSQL service is provisioned |
| Gemini/OCI agent processing | Not enabled in this scaffold |
| Production hosting / deployment | Not configured |

The API defaults to `CHAIN_MODE=unconfigured`. Keep it that way until a teammate
implements and tests the signer, contract integration, receipt verification,
authentication, and required secrets. Do not put private keys in browser code,
source control, container images, or this README.

## 🧭 API surface

| Method | Route | Current behavior |
| --- | --- | --- |
| `GET` | `/health` | Reports API availability and unconfigured wallet status |
| `GET` | `/api/state` | Returns persisted state, empty where no real data exists |
| `GET` | `/api/export?format=json\|csv` | Exports persisted records |
| `PATCH` | `/api/policy` | `503` until owner-authorized contract updates are implemented |
| `POST` / `PATCH` | `/api/allowlist` | `503` until contract writes are implemented |
| `POST` | `/api/sandbox/execute` | `503`; no payment is simulated |
| `POST` | `/api/agent/prompt` | `503` until a validated agent-to-contract path is implemented |
| `POST` | `/api/transactions/{tx_id}/resolve` | `503` until pending contract transactions are integrated |

## 🗃️ Database schema

The SQLAlchemy models in [`backend/app/db_models.py`](./backend/app/db_models.py)
define:

- `policy_settings` — configured guardrail policy
- `vault_state` — wallet/contract snapshots
- `allowlist_destinations` — destination metadata
- `firewall_activities` — audit/activity records
- `daily_metrics` — daily blocked totals
- `recent_requests` — velocity-window timestamps

SQLite is the no-setup local default. PostgreSQL URLs are normalized to the
synchronous Psycopg driver. Before using a shared or production database, add
migrations, authentication, backup/restore, retention, and access controls.

## 📦 Project map

```text
.
├── agentguard_protocol_firewall.tsx
├── src/                         # Vite entry point and global styles
├── backend/
│   ├── app/                     # FastAPI, schemas, ORM, configuration
│   ├── tests/                   # API and unconfigured-state tests
│   ├── Dockerfile
│   └── requirements.txt
├── contracts/
│   ├── src/AgentGuardVault.sol
│   ├── test/AgentGuardVault.t.sol
│   └── script/Deploy.s.sol
├── docs/agentguard-overview.svg
└── rest of the digital work.txt # Integration teammate handoff
```

## 🤝 Handoff and next steps

The [digital-work handoff](./rest%20of%20the%20digital%20work.txt) describes the
database fields, wallet and contract checklist, endpoint responsibilities,
secrets handling, and deployment tasks. The handoff is intentionally separated
from the runnable UI/API scaffold so the integration owner can complete those
parts without relying on fabricated data.

---

<div align="center">

Built for a hackathon demo · Safe by default: no wallet connected, no fake payment success

</div>
