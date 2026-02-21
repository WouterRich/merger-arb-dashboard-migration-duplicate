# M&A Merger Arb Dashboard v2

A full-stack merger arbitrage research and monitoring dashboard for tracking public M&A transactions. Built for hedge fund analysts who need to monitor deal spreads, regulatory timelines, SEC filings, and produce AI-ready research exports.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Python 3.12 · FastAPI · SQLModel · Pydantic v2 |
| Database | SQLite (dev/test) · MariaDB (production) |
| Frontend | React 18 · TypeScript · Vite |
| Styling | Custom CSS (dark theme, no framework) |

## Quick Start

### Prerequisites
- Python 3.12+
- Node.js 18+
- Git

### 1. Clone and install

```powershell
git clone https://github.com/<your-username>/merger-arb-dashboard-migration.git
cd merger-arb-dashboard-migration

# Backend
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt

# Frontend
cd ..\frontend
npm install
```

### 2. Run (development)

Open two terminals:

```powershell
# Terminal 1 — Backend (http://localhost:8000)
cd backend
.\.venv\Scripts\Activate.ps1
python run.py

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend
npm run dev
```

Open http://localhost:5173. The Vite dev server proxies `/api` → `http://localhost:8000`.

### 3. Configuration

Backend reads from environment variables or `backend/.env`:

| Variable | Default | Description |
|----------|---------|-------------|
| `TEST_MODE` | `true` | `true` = SQLite file, `false` = MariaDB |
| `SQLITE_PATH` | `ma_dashboard_test.db` | SQLite file path (test mode) |
| `DB_HOST` | `localhost` | MariaDB host (prod mode) |
| `DB_PORT` | `3306` | MariaDB port |
| `DB_USER` | `ma_dashboard` | MariaDB user |
| `DB_PASSWORD` | `changeme` | MariaDB password |
| `DB_NAME` | `ma_dashboard` | MariaDB database name |
| `DEBUG` | `false` | Enable debug logging |

## Features

### Deal Management
- Full CRUD for M&A transactions with target/acquirer details, deal terms, dates, status
- Bloomberg-style tickers (e.g. `EA US Equity`) with auto-CIK resolution from SEC
- Region support: NA, EU, UK, ASIA, Other
- Deal types: cash, stock, mixed, other

### Spread Analytics
- Real-time spread computation: gross spread, annualized return, days to close
- Fund-level settings: AUM, risk-free rate, borrow rate
- Per-deal spread terms: scaling %, financing, position sizing

### SEC EDGAR Integration
- **Auto CIK lookup**: Bloomberg ticker → SEC CIK number on deal create/update
- **Filing fetcher**: Pulls all M&A-relevant filings (DEFM14A, 8-K, S-4, SC 13D, SC 14D-9, 425, etc.)
- **Exhibit scanning**: Parses 8-K index pages for merger agreements (EX-2.1), press releases (EX-99.1)
- **Text extraction**: Converts SEC HTML filings to clean text (handles XBRL, tables, noise)
- **8-K classification**: Auto-classifies by item number (1.01 Material Agreement, 2.01 Deal Completion, etc.)
- **Deduplication**: Safe to re-fetch; skips already-stored filings by accession number
- SEC rate limiting: ~6.5 requests/sec per Fair Access Policy

### AI Export Workflow
- **One-click export**: Downloads a ZIP package ready to feed into ChatGPT/Claude
- **Region-specific prompts**: 4 variants (US/EU/UK/International) × 2 types (deal analysis + calendar extraction)
- **RESEARCH_CONTENT.txt**: Deal overview + table of contents + full text of all SEC filings + uploaded docs + calendar events + existing analysis
- **Pre-filled prompts**: Merger arb analysis prompt and calendar event extraction prompt auto-populated with deal details
- **README.txt**: Step-by-step workflow instructions for the AI analysis pipeline

### Research Management
- Filing type badges with color coding (DEFM14A, 8-K, S-4, etc.)
- Type filter pills with counts (SEC filing, article, news, etc.)
- Client-side search across titles, filing types, descriptions
- Last-fetch timestamp tracking

### Calendar & Regulatory
- Calendar event management (regulatory, shareholder, closing, deadline types)
- Regulatory filing tracker per jurisdiction
- Priority levels (P1 Critical, P2 Important, P3 Context)

### Prompt Management
- 8 default prompt templates seeded on first startup
- Region-specific deal analysis prompts (FTC-grade regulatory analysis, 10-section report structure)
- Region-specific calendar extraction prompts with jurisdiction-specific inference rules
- Editable via API — customize prompts per your workflow

## Project Structure

```
merger-arb-dashboard-migration/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── routes/          # FastAPI route handlers
│   │   │   │   ├── analysis.py  # Analysis, prompts, export ZIP
│   │   │   │   ├── calendar.py  # Calendar events CRUD
│   │   │   │   ├── deals.py     # Deal CRUD + auto-CIK
│   │   │   │   ├── regulatory.py # Regulatory filings CRUD
│   │   │   │   ├── research.py  # Research items + SEC fetch
│   │   │   │   └── spreads.py   # Spread computation + fund settings
│   │   │   └── schemas/         # Pydantic request/response schemas
│   │   ├── core/
│   │   │   ├── config.py        # Settings (env vars, .env file)
│   │   │   ├── database.py      # SQLModel engine + session
│   │   │   ├── exceptions.py    # Error handlers
│   │   │   └── logging.py       # Structured logging
│   │   ├── models/              # SQLModel ORM models
│   │   │   ├── deal.py          # Deal (master entity)
│   │   │   ├── research_item.py # SEC filings, articles, uploads
│   │   │   ├── calendar_event.py
│   │   │   ├── regulatory_filing.py
│   │   │   ├── spread_terms.py
│   │   │   ├── deal_analysis.py
│   │   │   ├── deal_price.py
│   │   │   ├── custom_prompt.py
│   │   │   ├── fund_settings.py
│   │   │   └── fund_rate.py
│   │   ├── utils/
│   │   │   ├── cik_lookup.py    # Bloomberg ticker → SEC CIK
│   │   │   ├── sec_fetcher.py   # Full EDGAR filing fetcher
│   │   │   ├── exporter.py      # AI-ready ZIP export builder
│   │   │   ├── default_prompts.py # 8 region-specific prompt templates
│   │   │   └── spread_calc.py   # Spread math (gross, annualized, etc.)
│   │   ├── services/            # Business logic (future)
│   │   └── main.py              # App factory + lifespan
│   ├── run.py                   # Entry point: python run.py
│   └── requirements.txt
│
├── frontend/
│   ├── src/
│   │   ├── api/                 # Axios API client modules
│   │   │   ├── client.ts        # Axios instance + interceptors
│   │   │   ├── deals.ts
│   │   │   ├── research.ts      # Includes SEC fetch + CIK lookup
│   │   │   ├── analysis.ts      # Includes export download
│   │   │   ├── calendar.ts
│   │   │   ├── regulatory.ts
│   │   │   └── spreads.ts
│   │   ├── components/
│   │   │   ├── deals/           # DealTable, DealForm
│   │   │   ├── research/        # ResearchList (filing badges, filters)
│   │   │   ├── calendar/        # CalendarView
│   │   │   ├── regulatory/      # RegulatoryTable
│   │   │   ├── spreads/         # SpreadsTable, SpreadTermsForm, FundSettings
│   │   │   ├── layout/          # AppLayout, Sidebar
│   │   │   └── common/          # Shared UI components
│   │   ├── pages/               # Route-level page components
│   │   ├── types/               # TypeScript interfaces
│   │   ├── hooks/               # Custom React hooks
│   │   ├── utils/               # Formatting helpers
│   │   └── App.tsx              # React Router config
│   ├── vite.config.ts           # Vite + API proxy
│   └── package.json
│
├── AI_CONTEXT.md                # AI assistant briefing (read this first)
├── MIGRATION_STATUS.md          # Feature completion tracker
└── README.md                    # This file
```

## API Endpoints

All endpoints are prefixed with `/api/v1`.

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/deals` | List deals (filter: status, region) |
| `POST` | `/deals` | Create deal (auto-resolves CIK) |
| `GET` | `/deals/{id}` | Get deal with relationships |
| `PUT` | `/deals/{id}` | Update deal |
| `DELETE` | `/deals/{id}` | Delete deal + cascade |
| `GET` | `/research/{deal_id}` | List research items (search, sort, filter) |
| `POST` | `/research/{deal_id}` | Add research item |
| `POST` | `/research/{deal_id}/fetch-sec` | Fetch SEC EDGAR filings |
| `GET` | `/research/{deal_id}/type-counts` | Research type counts |
| `GET` | `/export/{deal_id}` | Download AI export ZIP |
| `GET` | `/spreads` | Computed spreads for all deals |
| `GET/PUT` | `/spreads/{deal_id}/terms` | Spread terms per deal |
| `GET/PUT` | `/fund-settings` | Fund-level settings |
| `GET/POST` | `/calendar` | Calendar events |
| `GET/POST` | `/regulatory` | Regulatory filings |
| `GET` | `/prompts` | List prompt templates |
| `PATCH` | `/prompts/{key}` | Edit prompt template |
| `GET` | `/health` | Health check |

## Database Models

The `Deal` is the master entity. All other models reference it via `deal_id` foreign key with cascade delete.

```
Deal (1) ──→ (N) ResearchItem     SEC filings, articles, uploaded docs
     ├──→ (N) CalendarEvent       Timeline events
     ├──→ (N) RegulatoryFiling    Per-jurisdiction regulatory tracking
     ├──→ (1) DealAnalysis        AI-generated analysis text
     ├──→ (1) SpreadTerms         Per-deal spread parameters
     └──→ (N) DealPrice           Historical price snapshots

FundSettings (singleton)          AUM, risk-free rate, borrow rate
FundRate (N)                      Historical fund rates
CustomPrompt (N)                  Editable prompt templates
```

## Version History

| Tag | Description |
|-----|-------------|
| `v2.1.0` | SEC EDGAR fetcher + AI export workflow |
| `v2.0.0` | Initial migration: FastAPI + React + all CRUD |
