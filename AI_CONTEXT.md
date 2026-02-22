# AI Context — Merger Arb Dashboard v3.0.0

> **Read this first.** This document is written specifically for AI assistants (Claude, ChatGPT, Copilot, etc.) to quickly understand this codebase and continue development effectively.

## What This Project Is

A **merger arbitrage research dashboard** used by a hedge fund analyst to track public M&A deals. The core workflow is:

1. **Create a deal** (target company + acquirer + deal terms + Bloomberg ticker)
2. **Fetch SEC filings** from EDGAR automatically (proxy statements, 8-Ks, merger agreements, etc.)
3. **Export everything** as an AI-ready ZIP (research content + pre-filled analysis prompts)
4. **Feed the export into ChatGPT/Claude** for deep regulatory analysis and calendar extraction
5. **Monitor spreads, regulatory timelines, and calendar events** as the deal progresses

**This is a single-user desktop application**, not a multi-tenant web service. No auth, no user accounts. The user runs it locally on Windows with PowerShell.

## Architecture

```
Frontend (React 18 + TypeScript + Vite)  →  localhost:5173
    ↓ Vite proxy /api → localhost:8001
Backend (FastAPI + SQLModel + Pydantic v2)  →  localhost:8001
    ↓
Database: SQLite file (dev) or MariaDB (prod)
```

## IT Guidelines (MUST follow these)

These are non-negotiable standards from the IT department:

1. **FastAPI** for the Python backend (not Flask)
2. **MariaDB** as production database, **SQLite** for dev/test (`TEST_MODE=true`)
3. **SQLModel** (by tiangolo) for all DB interactions — proper models with PKs, FKs, unique constraints, indexes. Centralized connection pool.
4. **Structured types** — use dataclasses, TypedDict, NamedTuple, Pydantic BaseModel. Never return anonymous `dict` from API routes.
5. **Type hints everywhere** — use built-in `list`, `dict`, `str | None` (not `List`, `Dict`, `Optional` from typing). Exception: `Optional` is required for SQLModel `Relationship` forward references.
6. **No try-except spam** — raise in low-level functions, catch centrally via `AppError` hierarchy + FastAPI exception handlers. Only use try-except at boundaries (HTTP calls, file I/O, JSON parsing).
7. **Good naming, clear control flow, no repetition** (DRY).
8. **Centralized logging** — `from app.core.logging import logger` everywhere. Log extensively with appropriate levels (DEBUG, INFO, WARNING, ERROR).
9. **React TypeScript** — proper types/interfaces everywhere, no `any`. Structured routing, API calls, components. npm as package manager.

## Conventions & Patterns

### Backend
- **All API routes** prefixed `/api/v1` — registered in `app/main.py`
- **Schemas** in `backend/app/api/schemas/` — separate from models. Never return ORM models directly.
- **Error handling**: routes raise `NotFoundError`, `ValidationError`, `ConflictError` → caught by middleware in `core/exceptions.py`
- **Database sessions**: `session: Session = Depends(get_session)` in every route
- **No `= None` defaults on required Pydantic fields**: Pydantic v2 strips fields with `= None` from serialization. Use `field: str | None` (no default) for fields that should always appear in JSON.
- **FundConfig** (frozen dataclass in `schemas/spread.py`): used to pass fund settings to `compute_spreads()` — replaces the old anonymous dict pattern
- **Bloomberg-style tickers**: formatted like `EA US Equity`, `PEN US Equity`. CIK lookup extracts the first word.

### Frontend
- **No component library** — custom CSS with CSS variables, dark theme in `index.css`
- **Shared components in `common/`**: `FilterDropdown` (multi-select), `DateInput` (auto-formatting), `StatusBadge`
- **Shared utilities in `utils/format.ts`**: `formatNumber`, `formatPct`, `formatDate`, `regionColor`, `statusColor`, `humanize`, `autoFormatDate`, `isoToDisplay`, `displayToIso`
- **Client-side filtering**: DealTable and SpreadsTable fetch all data, filter in browser with multi-select dropdowns. Status defaults to "active" only.
- **Totals recalculation**: SpreadsTable recomputes totals from filtered rows (not backend totals)
- **Region color badges**: NA=blue (#3b7dd8), EU=green (#2ea86f), APAC=orange (#e8760b), LATAM=purple (#8b5cf6), MEA=gold (#c99a2e)
- **No duplicate code**: FilterDropdown, date helpers, format functions each live in one place only

## Key Files You'll Edit Most

| File | Purpose |
|------|---------|
| `backend/app/api/routes/spreads.py` | Spread computation, fund settings, prices, rates |
| `backend/app/api/routes/deals.py` | Deal CRUD + auto-CIK |
| `backend/app/api/schemas/spread.py` | All spread-related schemas + FundConfig dataclass |
| `backend/app/utils/spread_calc.py` | Core spread math engine |
| `backend/app/utils/sec_fetcher.py` | SEC EDGAR integration (~820 lines) |
| `frontend/src/components/spreads/SpreadsTable.tsx` | Main spreads view (filters, inline edit, totals) |
| `frontend/src/components/deals/DealTable.tsx` | Main deals view (filters, inline edit, actions) |
| `frontend/src/components/common/FilterDropdown.tsx` | Reusable multi-select filter (used on both pages) |
| `frontend/src/utils/format.ts` | All formatting/color/date helpers |
| `frontend/src/types/spread.ts` | SpreadRow, SpreadsTotals interfaces |
| `frontend/src/index.css` | All styling (dark theme, filter dropdowns, tables) |

## Data Model

```
Deal (master entity)
 ├── ResearchItem[]      — SEC filings, articles, uploaded documents
 ├── CalendarEvent[]     — Timeline events (regulatory, shareholder, closing)
 ├── RegulatoryFiling[]  — Per-jurisdiction regulatory tracking
 ├── DealAnalysis (1:1)  — AI-generated analysis text + PDF
 ├── SpreadTerms (1:1)   — Per-deal spread parameters (scaling, financing)
 └── DealPrice[]         — Historical price snapshots

FundSettings (singleton) — Fund size, risk per deal, base currency
FundRate[]               — Funding rates, WHT rates, FX rates by region
CustomPrompt[]           — Editable prompt templates (8 defaults)
```

All child entities cascade-delete when a Deal is deleted.

## Important: Pydantic v2 Serialization

A critical gotcha: in Pydantic v2 with FastAPI, fields declared as `field: str | None = None` may be **excluded** from JSON serialization even when the value is explicitly set. This caused a major bug where status, region, currency, and dates were missing from the spreads API response.

**Rule**: For fields that should always appear in the API response, declare them as `field: str | None` (no default). Only use `= None` if the field is truly optional in the schema and you're okay with it being omitted from JSON.

## SEC EDGAR Integration

The SEC fetcher is the most complex subsystem:

1. **CIK Lookup** (`utils/cik_lookup.py`): `https://www.sec.gov/files/company_tickers.json` → ticker-to-CIK. Cached.
2. **Filing Fetch** (`utils/sec_fetcher.py`): EDGAR submissions API → filter M&A types → fetch HTML → extract text → classify. Rate limited (~6.5 req/sec).
3. **Deduplication**: Uses `accession_number`. Safe to re-fetch.
4. **Error handling**: `_sec_get_bytes()` handles HTTP errors, gzip decompression, encoding. Callers catch at the loop level. No double-catching.

## AI Export Workflow

The export system (`utils/exporter.py`) produces a ZIP:
- `PROMPT_1_Deal_Analysis.txt` — region-specific merger arb analysis prompt
- `PROMPT_2_Calendar_Events.txt` — calendar event extraction prompt
- `RESEARCH_CONTENT.txt` — all research data concatenated
- `README.txt` — workflow instructions

Templates stored in `custom_prompts` table, seeded from `utils/default_prompts.py`.

## What's Working (v3.0.0)

- ✅ Full deal CRUD with auto-CIK resolution
- ✅ Multi-select filter dropdowns on Deals and Spreads pages (Ticker, Status, Type, Region)
- ✅ Region color badges on both Deals and Spreads tables
- ✅ Status filter defaults to Active on both pages
- ✅ SEC EDGAR fetcher (fetch button on Research tab)
- ✅ AI export ZIP (Export button on deal detail)
- ✅ Spread computation: gross/net, annualized, implied probability, position sizing
- ✅ Carry components: borrow, dividends, WHT, funding
- ✅ Fund settings: fund size, risk per deal, base currency, rates by region
- ✅ Inline editing: prices on Spreads, expected close/spread-on-break on Deals
- ✅ Filtered totals recalculation on Spreads page
- ✅ Calendar month grid view with event badges + JSON import
- ✅ Research list with filing badges, type filters, search
- ✅ Regulatory filing CRUD
- ✅ 8 default prompt templates
- ✅ Dark theme UI
- ✅ All IT guidelines met (typed schemas, centralized error handling, logging, no `any`)

## What's NOT Working Yet

### 1. Regulatory Deadline Computation + Phase History
**Priority: High**

The old app auto-computed statutory deadlines based on jurisdiction and phase (HSR 30 days, EC Phase I 25 working days, CMA 40 working days, etc.), tracked phase transitions, and synced deadlines to calendar events. The model already has all fields — only computation logic and UI are missing.

### 2. Research File Upload + Text Extraction
**Priority: Medium**

PDF/DOCX/image upload with automatic text extraction. The ResearchItem model has `file_path`, `file_type`, `file_size` fields ready.

### 3. Analysis Page UI
**Priority: Low**

API endpoints exist (`GET/PUT /analysis/{deal_id}`). Need frontend page for viewing/uploading analysis text and PDFs.

### 4. Calendar ↔ Regulatory Sync
**Priority: Low**

Regulatory deadlines should auto-create/update calendar events. CalendarEvent model has `source` and `source_id` fields ready.

## How to Run

```powershell
# Backend (Terminal 1)
cd backend
.\.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --reload --port 8001

# Frontend (Terminal 2)
cd frontend
npm run dev
```

Database: SQLite file at `backend/merger_arb.db` (auto-created on first run in test mode).

## Environment & Tooling

- **Python 3.11** on Windows with PowerShell
- **Node 18+** with npm
- **Git + GitHub** — repo: `WouterRich/merger-arb-dashboard-migration`
- **No Docker** — runs directly on the machine
- **No CI/CD** — manual deployment
- **SQLite for dev** — no database server needed

## Previous Project Reference

This is a migration from a Flask + Jinja2 + raw SQL app. The old project may exist locally at `C:\Users\richters\Coding\merger-arb-dashboard-home-main\`. Key old files for features not yet migrated:
- `app/utils/file_processor.py` (277 lines) — PDF/DOCX text extraction
- `app/routes/regulatory.py` — Deadline computation, phase history, calendar sync
- `app/utils/dedup.py` — Research deduplication logic
