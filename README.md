# M&A Merger Arb Dashboard v6.0

A full-stack merger arbitrage research and monitoring dashboard for tracking public M&A transactions. Built for hedge fund analysts who need to monitor deal spreads, regulatory timelines, SEC filings, and produce AI-ready research exports.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Python 3.11+ · FastAPI · SQLModel · Pydantic v2 |
| Database | SQLite (dev/test) · MariaDB (production) |
| Frontend | React 18 · TypeScript · Vite |
| Styling | Custom CSS (light theme, no framework) |
| Fonts | DM Sans (body + numbers) · JetBrains Mono (code) |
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
uvicorn app.main:create_app --factory --reload --port 8001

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

### Portfolio Dashboard
- **5 summary cards**: Active Deals, Avg Ann Gross %, Avg Ann Net %, Total Potential Gain (€), Avg Impl Prob (weighted by gain €)
- **Visualization row**: Risk Distribution stacked bar · Deal Type Mix bar (Cash/Stock/Combo) · Region Breakdown SVG donut — all with count/notional (€) toggle
- **Approaching Close table**: 30/60/90-day configurable window; urgency left-border (red ≤14d, amber ≤30d); scrollable with sticky header
- **Top Movers**: biggest 1D/1W/1M ann_gross % changes with colored delta cells and tab toggle
- **Top by Potential Gain**: Risk · Ticker · Status · Ann Gross % · Ann Net % · Gain € — show all / show less toggle
- **7-day calendar events**: scrollable widget; ticker + event title both link to deal
- **Regulatory Deadlines**: UpcomingDeadlines widget in right column (scrollable, up to 12 items)
- Right column is sticky; all table sections have bounded scroll areas for use with large portfolios

### Deal Management
- Full CRUD for M&A transactions with target/acquirer details, deal terms, dates, status
- Bloomberg-style tickers (e.g. `EA US Equity`) with auto-CIK resolution from SEC EDGAR
- Multi-select filter dropdowns: Ticker, Status, Type, Region (defaults to Active)
- Region color badges (NA=blue, EU=green, APAC=orange, LATAM=purple, MEA=gold)
- Regulatory authority badges per deal (FTC/DOJ, EC, CMA etc. — only pending filings shown)
- Manual risk flag (Red/Yellow/Green) — inline-editable cyclic dot on every deal row
- Inline editing of Expected Close and Spread/Break via double-click
- Segment-based date input: click MM, DD, or YYYY independently; typing never corrupts adjacent segments
- Sortable columns including Risk flag column; `table-layout: fixed` for guaranteed alignment

### Spread Analytics
- Real-time spread computation: gross/net spread, annualized return, implied probability
- Implied probability: `1 − net / (net + |downside|)` (risk-neutral breakeven)
- Deal-type-aware funding/borrow: Cash = fund full long; Stock = netted, borrow short; Combo = fund cash portion, borrow short
- Deal-type-aware break/downside: Cash = price level; Stock/Combo = spread level
- Carry components: borrow cost, dividend income, withholding tax, funding cost
- Position sizing: `max_shares = risk_per_deal_EUR / (|downside| × fx_rate)`
- Fund-level settings: fund size, risk per deal (EUR), base currency
- Multi-select filters with totals recalculation
- Sortable Risk flag column (green → yellow → red)
- **Ann Gross sparkline** (Trend column): 30-point SVG polyline of historical ann_gross % per deal; green if improved, red if worsened; lazily fetched per row

### Regulatory Tracking
- 10-jurisdiction deadline computation engine (HSR, EC, CMA, ACCC, JFTC, CADE, SAMR, Canada, KFTC, Other)
- Phase history tracking with automatic transition timestamps
- Gantt timeline v2: date axis, hover crosshair, tooltips, legend, phase names on bars, deadline markers, filing dots
- Upcoming deadlines sidebar (360px, 14 items, phase labels)
- Table view with sortable columns + grouped-by-deal card view (toggle)
- **Inline deadline edit**: double-click any Deadline cell to edit directly in table or grouped view
- Ticker links navigate to deal detail regulatory tab
- Calendar ↔ Regulatory bidirectional sync

### SEC EDGAR Integration
- Auto CIK lookup from Bloomberg ticker, filing fetcher, exhibit scanning, text extraction, 8-K classification
- Deduplication by accession number, SEC rate limiting (~6.5 req/sec)

### AI Export Workflow
- One-click ZIP export with region-specific prompts + consolidated RESEARCH_CONTENT.txt
- 4 prompt variants (US/EU/UK/Intl) × 2 types (deal analysis + calendar extraction)
- Uploaded research documents included in `uploaded_files/` folder in ZIP
- Step-by-step README.txt included in every export

### Research Management
- Filing type badges, type filter pills, client-side search, last-fetch tracking
- File upload: PDF, DOCX, TXT, MD, CSV, HTML, PNG/JPG (up to 50 MB)
- Auto text extraction on upload for inclusion in AI export
- File indicator column with inline viewer
- Edit modal for all research item fields
- SEC fetch freshness indicator: green < 3 days, orange 3–14 days, red > 14 days

### Calendar & Events
- Month grid view with event badges, event CRUD, JSON import
- Bidirectional sync with regulatory deadlines

### Analysis Tab (per deal)
- Notes / investment thesis text area (persisted to `DealAnalysis`)
- PDF / DOCX upload with inline iframe viewer
- Export button: downloads AI-ready ZIP for the deal

### Settings
- Custom prompt editing: view and modify any of the 8 default AI prompt templates
- Fund settings: fund size, risk per deal, base currency, funding/WHT/FX rates

## Project Structure

```
merger-arb-dashboard-migration/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── routes/           # FastAPI route handlers
│   │   │   │   ├── analysis.py   # Analysis, prompts, export ZIP
│   │   │   │   ├── calendar.py   # Calendar CRUD + regulatory backpropagation
│   │   │   │   ├── deals.py      # Deal CRUD + auto-CIK
│   │   │   │   ├── regulatory.py # Regulatory filings + deadline engine
│   │   │   │   ├── research.py   # Research items + SEC fetch + file upload
│   │   │   │   └── spreads.py    # Spread computation + sparkline + movers
│   │   │   └── schemas/          # Pydantic request/response schemas
│   │   ├── core/                 # Config, database, errors, logging
│   │   ├── models/               # SQLModel ORM models (11 tables)
│   │   ├── utils/
│   │   │   ├── spread_calc.py    # Spread math (deal-type-aware)
│   │   │   ├── deadline_calc.py  # 10-jurisdiction deadline computation
│   │   │   ├── regulatory_sync.py # Filing → calendar event sync
│   │   │   ├── sec_fetcher.py    # Full EDGAR filing fetcher
│   │   │   ├── exporter.py       # AI-ready ZIP export builder
│   │   │   ├── cik_lookup.py     # Bloomberg ticker → SEC CIK
│   │   │   ├── file_processor.py # File upload + text extraction
│   │   │   └── default_prompts.py # 8 region-specific prompt templates
│   │   └── main.py               # App factory + lifespan
│   └── requirements.txt
│
├── frontend/src/
│   ├── components/
│   │   ├── common/           # FilterDropdown, DateInput (segment-based), StatusBadge
│   │   ├── deals/            # DealTable, DealForm
│   │   ├── spreads/          # SpreadsTable (+ SparklineCell), SpreadTermsForm, FundSettings
│   │   ├── calendar/         # CalendarView, CalendarMonthGrid, JsonImport
│   │   ├── regulatory/       # RegulatoryTable, RegulatoryGantt, UpcomingDeadlines
│   │   ├── research/         # ResearchList (file upload + edit modal)
│   │   └── layout/           # AppLayout, Sidebar
│   ├── pages/                # 7 route-level pages (DashboardPage is the main one)
│   ├── types/                # TypeScript interfaces
│   └── utils/format.ts       # Numbers, dates, colors, helpers
│
├── AI_CONTEXT.md             # AI assistant onboarding guide
├── MIGRATION_STATUS.md       # Feature status + roadmap
└── README.md
```

## Database Models

```
Deal (1) ──→ (N) ResearchItem     SEC filings, articles, uploaded docs
     ├──→ (N) CalendarEvent       Timeline events
     ├──→ (N) RegulatoryFiling    Per-jurisdiction regulatory tracking
     ├──→ (1) DealAnalysis        AI-generated analysis text + document
     ├──→ (1) SpreadTerms         Per-deal spread parameters
     └──→ (N) DealPrice           Historical price snapshots

FundSettings (singleton, id=1)    Fund size, risk per deal, base currency
FundRate (N)                      Funding rates, WHT rates, FX rates by region
CustomPrompt (N)                  Editable prompt templates (8 defaults)
```

## Version History

| Tag | Description |
|-----|-------------|
| `v6.0.0` | Production readiness documentation: `ROADMAP.md` (6 planned v6.0 features — Analytics/Charts page, Bulk Price Update, Position Tracking, Alert Thresholds, Deal Detail Chart, Regulatory Progress Bars) + `IT_DEPLOYMENT.md` (full IT operations manual: MariaDB setup, multi-user network, Bloomberg price automation, WHT/FX import scripts, dividend auto-import, backup strategy) |
| `v5.2.0` | Dashboard overhaul: viz row (Risk/Type/Region cards), Top Movers widget, configurable approaching-close, weighted impl prob, regulatory deadlines widget, event title links, sticky right column; Ann Gross sparkline Trend column on SpreadsTable; new backend endpoints `/spreads/sparkline/{id}` and `/spreads/movers` |
| `v5.1.0` | Risk flag sortable on Deals & Spreads; Dashboard redesigned (5 cards, 7-day calendar widget, Top 10 by potential gain); Regulatory inline deadline edit |
| `v5.0.0` | Research file upload + edit modal; segment-based date input rewrite; CIK auto-resolution fix; table overflow fix; slashed-zero font fix (DM Sans tabular-nums); DealTable Actions column visible; roadmap defined |
| `v3.2.0` | Regulatory engine (10 jurisdictions, Gantt v2, calendar sync), spread calc fixes (deal-type funding/borrow/break), native date pickers, table alignment |
| `v3.0.0` | Code quality: typed schemas, deduplicated frontend, sec_fetcher cleanup |
| `v2.6.0` | Multi-select filters on Deals & Spreads, region color badges, Pydantic fix |
| `v2.2.0` | Spreads overview with fund settings, carry components, inline editing |
| `v2.1.0` | SEC EDGAR fetcher + AI export workflow |
| `v2.0.0` | Initial migration: FastAPI + React + all CRUD |
