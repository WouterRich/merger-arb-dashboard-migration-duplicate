# M&A Merger Arb Dashboard v3

A full-stack merger arbitrage research and monitoring dashboard for tracking public M&A transactions. Built for hedge fund analysts who need to monitor deal spreads, regulatory timelines, SEC filings, and produce AI-ready research exports.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Python 3.11+ · FastAPI · SQLModel · Pydantic v2 |
| Database | SQLite (dev/test) · MariaDB (production) |
| Frontend | React 18 · TypeScript · Vite |
| Styling | Custom CSS (dark theme, no framework) |
| Package Mgr | npm (frontend) · pip (backend) |

## Quick Start

### Prerequisites
- Python 3.11+
- Node.js 18+
- Git

### 1. Clone and install

```powershell
git clone https://github.com/WouterRich/merger-arb-dashboard-migration.git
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
# Terminal 1 — Backend (http://localhost:8001)
cd backend
.\.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload --port 8001

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend
npm run dev
```

Open http://localhost:5173. The Vite dev server proxies `/api` → backend.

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
- Multi-select filter dropdowns: Ticker, Status, Type, Region (defaults to Active)
- Region color badges (NA=blue, EU=green, APAC=orange, LATAM=purple, MEA=gold)
- Client-side filtering with instant results
- Inline editing of Expected Close date and Spread/Break via double-click
- Sortable columns with direction indicators

### Spread Analytics
- Real-time spread computation: gross/net spread, annualized return, implied probability
- Carry components: borrow cost, dividend income, withholding tax, funding cost
- Fund-level settings: fund size, risk per deal, base currency
- Per-deal spread terms: cash/stock terms, scaling %, FX rates, collar parameters
- Multi-select filters (Ticker, Status, Type, Region) with totals recalculation
- Status defaults to Active — filtered totals recompute from visible rows
- Position sizing: max shares, scaled shares, gain/risk in EUR
- Inline price editing with date tracking

### SEC EDGAR Integration
- Auto CIK lookup: Bloomberg ticker → SEC CIK number on deal create/update
- Filing fetcher: Pulls all M&A-relevant filings (DEFM14A, 8-K, S-4, SC 13D, SC 14D-9, 425, etc.)
- Exhibit scanning: Parses 8-K index pages for merger agreements (EX-2.1), press releases (EX-99.1)
- Text extraction: Converts SEC HTML filings to clean text (handles XBRL, tables, noise)
- 8-K classification: Auto-classifies by item number (1.01 Material Agreement, 2.01 Deal Completion, etc.)
- Deduplication: Safe to re-fetch; skips already-stored filings by accession number
- SEC rate limiting: ~6.5 requests/sec per Fair Access Policy

### AI Export Workflow
- One-click export: Downloads a ZIP package ready to feed into ChatGPT/Claude
- Region-specific prompts: 4 variants (US/EU/UK/International) × 2 types (deal analysis + calendar extraction)
- RESEARCH_CONTENT.txt: Deal overview + table of contents + full text of all SEC filings + uploaded docs + calendar events + existing analysis
- Pre-filled prompts auto-populated with deal details
- README.txt: Step-by-step workflow instructions for the AI analysis pipeline

### Calendar & Regulatory
- Calendar month grid view with day cells and event badges
- Calendar event CRUD with type filtering and deal filtering
- JSON import from AI-generated calendar output
- Regulatory filing tracker per jurisdiction
- Priority levels (P1 Critical, P2 Important, P3 Context)

### Research Management
- Filing type badges with color coding (DEFM14A, 8-K, S-4, etc.)
- Type filter pills with counts (SEC filing, article, news, etc.)
- Client-side search across titles, filing types, descriptions
- Last-fetch timestamp tracking

## Project Structure

```
merger-arb-dashboard-migration/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── routes/           # FastAPI route handlers
│   │   │   │   ├── analysis.py   # Analysis, prompts, export ZIP
│   │   │   │   ├── calendar.py   # Calendar events CRUD
│   │   │   │   ├── deals.py      # Deal CRUD + auto-CIK
│   │   │   │   ├── regulatory.py # Regulatory filings CRUD
│   │   │   │   ├── research.py   # Research items + SEC fetch
│   │   │   │   └── spreads.py    # Spread computation + fund settings
│   │   │   └── schemas/          # Pydantic request/response schemas
│   │   │       ├── common.py     # Research, calendar, regulatory schemas
│   │   │       ├── deal.py       # Deal CRUD schemas
│   │   │       └── spread.py     # Spread, price, fund schemas + FundConfig
│   │   ├── core/
│   │   │   ├── config.py         # Settings (env vars, .env)
│   │   │   ├── database.py       # SQLModel engine + connection pool
│   │   │   ├── exceptions.py     # Centralized error handlers
│   │   │   └── logging.py        # Centralized logger
│   │   ├── models/               # SQLModel ORM models (11 tables)
│   │   ├── utils/
│   │   │   ├── cik_lookup.py     # Bloomberg ticker → SEC CIK
│   │   │   ├── sec_fetcher.py    # Full EDGAR filing fetcher
│   │   │   ├── exporter.py       # AI-ready ZIP export builder
│   │   │   ├── default_prompts.py # 8 region-specific prompt templates
│   │   │   └── spread_calc.py    # Spread math engine
│   │   └── main.py               # App factory + lifespan
│   ├── run.py
│   └── requirements.txt
│
├── frontend/
│   ├── src/
│   │   ├── api/                  # Typed Axios API client modules
│   │   ├── components/
│   │   │   ├── common/           # FilterDropdown, DateInput, StatusBadge
│   │   │   ├── deals/            # DealTable, DealForm
│   │   │   ├── spreads/          # SpreadsTable, SpreadTermsForm, FundSettings
│   │   │   ├── calendar/         # CalendarView, CalendarMonthGrid, JsonImport
│   │   │   ├── research/         # ResearchList
│   │   │   ├── regulatory/       # RegulatoryTable
│   │   │   └── layout/           # AppLayout, Sidebar
│   │   ├── pages/                # 6 route-level pages
│   │   ├── types/                # TypeScript interfaces
│   │   ├── hooks/                # useApi custom hook
│   │   ├── utils/format.ts       # Numbers, dates, colors, helpers
│   │   └── App.tsx               # React Router config
│   ├── vite.config.ts
│   └── package.json
│
├── AI_CONTEXT.md                 # AI assistant briefing
└── README.md
```

## Database Models

The `Deal` is the master entity. All child models reference it via `deal_id` foreign key with cascade delete.

```
Deal (1) ──→ (N) ResearchItem     SEC filings, articles, uploaded docs
     ├──→ (N) CalendarEvent       Timeline events
     ├──→ (N) RegulatoryFiling    Per-jurisdiction regulatory tracking
     ├──→ (1) DealAnalysis        AI-generated analysis text
     ├──→ (1) SpreadTerms         Per-deal spread parameters
     └──→ (N) DealPrice           Historical price snapshots

FundSettings (singleton, id=1)    Fund size, risk per deal, base currency
FundRate (N)                      Funding rates, WHT rates, FX rates by region
CustomPrompt (N)                  Editable prompt templates (8 defaults)
```

## IT Guidelines Compliance (v3.0.0)

| Guideline | Status |
|-----------|--------|
| FastAPI (not Flask) | ✅ |
| MariaDB + SQLite dev mode | ✅ |
| SQLModel with proper models | ✅ 11 models, FKs, unique constraints, indexes |
| Structured types (not dicts) | ✅ FundConfig dataclass, typed schemas everywhere |
| Type hints (built-in syntax) | ✅ `list`, `dict`, `str \| None` throughout |
| Centralized error handling | ✅ AppError hierarchy + global exception handlers |
| Centralized logging | ✅ `from app.core.logging import logger` — 66 log calls |
| Connection pooling | ✅ pool_size, max_overflow, pool_recycle, pre_ping |
| React TypeScript (no `any`) | ✅ Proper interfaces, typed API layer |
| npm package manager | ✅ |

## Version History

| Tag | Description |
|-----|-------------|
| `v3.0.0` | Code quality: typed schemas, deduplicated frontend, sec_fetcher cleanup |
| `v2.6.0` | Multi-select filters on Deals & Spreads, region color badges, Pydantic fix |
| `v2.2.0` | Spreads overview with fund settings, carry components, inline editing |
| `v2.1.0` | SEC EDGAR fetcher + AI export workflow |
| `v2.0.0` | Initial migration: FastAPI + React + all CRUD |
