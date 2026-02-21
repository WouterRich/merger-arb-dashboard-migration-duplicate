# AI Context — Merger Arb Dashboard

> **Read this first.** This document is written specifically for AI assistants (Claude, ChatGPT, Copilot, etc.) to quickly understand this codebase and continue development effectively.

## What This Project Is

A **merger arbitrage research dashboard** used by a hedge fund analyst to track public M&A deals. The core workflow is:

1. **Create a deal** (target company + acquirer + deal terms + Bloomberg ticker)
2. **Fetch SEC filings** from EDGAR automatically (proxy statements, 8-Ks, merger agreements, etc.)
3. **Export everything** as an AI-ready ZIP (research content + pre-filled analysis prompts)
4. **Feed the export into ChatGPT/Claude** for deep regulatory analysis and calendar extraction
5. **Monitor spreads, regulatory timelines, and calendar events** as the deal progresses

## Architecture

```
Frontend (React 18 + TypeScript + Vite)  →  localhost:5173
    ↓ Vite proxy /api → localhost:8000
Backend (FastAPI + SQLModel + Pydantic v2)  →  localhost:8000
    ↓
Database: SQLite file (dev) or MariaDB (prod)
```

**This is a single-user desktop application**, not a multi-tenant web service. No auth, no user accounts. The user runs it locally on their machine.

## Tech Decisions & Conventions

- **SQLModel** for ORM — models in `backend/app/models/`, each file = one table
- **Pydantic v2** schemas in `backend/app/api/schemas/` for request/response validation
- **No ORM relationships in API responses** — routes manually query related data
- **SQLite in test mode** (`TEST_MODE=true` in config) — the default for development
- **MariaDB for production** (`TEST_MODE=false`) — same models, SQLModel handles both
- **All API routes** prefixed `/api/v1` — registered in `app/main.py`
- **Frontend API client**: centralized Axios instance in `frontend/src/api/client.ts` (120s timeout)
- **No component library** — custom CSS with CSS variables, dark theme in `index.css`
- **Bloomberg-style tickers**: tickers are formatted like `EA US Equity`, `PEN US Equity`. The CIK lookup extracts the first word as the stock ticker.

## Key Files You'll Edit Most

| File | Purpose |
|------|---------|
| `backend/app/api/routes/*.py` | API endpoints — this is where business logic lives |
| `backend/app/models/*.py` | Database models (SQLModel classes) |
| `backend/app/utils/*.py` | Heavy utilities: SEC fetcher, exporter, prompts |
| `frontend/src/pages/*.tsx` | Page-level components (one per route) |
| `frontend/src/components/**/*.tsx` | Reusable UI components |
| `frontend/src/api/*.ts` | API call functions (one file per resource) |
| `frontend/src/types/*.ts` | TypeScript interfaces matching backend schemas |

## Data Model (Entity Relationships)

```
Deal (master entity)
 ├── ResearchItem[]      — SEC filings, articles, uploaded documents
 ├── CalendarEvent[]     — Timeline events (regulatory, shareholder, closing)
 ├── RegulatoryFiling[]  — Per-jurisdiction regulatory tracking
 ├── DealAnalysis (1:1)  — AI-generated analysis text + PDF
 ├── SpreadTerms (1:1)   — Per-deal spread parameters (scaling, financing)
 └── DealPrice[]         — Historical price snapshots

FundSettings (singleton) — AUM, risk-free rate, borrow rate
FundRate[]               — Historical fund rate entries
CustomPrompt[]           — Editable prompt templates (8 defaults)
```

All child entities cascade-delete when a Deal is deleted.

## Important: SEC EDGAR Integration

The SEC fetcher is the most complex subsystem. Here's how it works:

1. **CIK Lookup** (`utils/cik_lookup.py`): Calls `https://www.sec.gov/files/company_tickers.json` to resolve stock ticker → 10-digit CIK. Cached after first call.

2. **Filing Fetch** (`utils/sec_fetcher.py`):
   - Hits `https://data.sec.gov/submissions/CIK{padded}.json` for filing index
   - Filters to M&A filing types: DEFM14A, 8-K, S-4, SC 13D, SC 14D-9, SC TO-T, 425, etc.
   - For parent filings (8-K, S-4, SC TO-T), scans the filing index page for exhibits
   - Downloads full HTML text of each filing/exhibit
   - Extracts clean text from SEC HTML (BeautifulSoup, handles XBRL noise)
   - Classifies 8-K filings by item number (1.01, 2.01, etc.)
   - Rate limited to ~6.5 req/sec (SEC allows 10/sec)
   - User-Agent header required by SEC Fair Access Policy

3. **Storage**: Each filing → one `ResearchItem` row with `research_type="SEC filing"`, `filing_type`, `accession_number`, `text_content` (full extracted text), `filing_description`, and `url`.

4. **Deduplication**: Uses `accession_number` to skip already-fetched filings. Safe to re-run.

## Important: AI Export Workflow

The export system (`utils/exporter.py`) produces a ZIP that the user uploads to ChatGPT or Claude:

- **PROMPT_1_Deal_Analysis.txt**: ~700-line merger arb analysis prompt. Region-specific (US prompts reference SEC filings, UK prompts reference CMA/Takeover Code, EU prompts reference EC merger regulation). Pre-filled with `{TARGET}`, `{ACQUIRER}`, `{DATE}`, etc.
- **PROMPT_2_Calendar_Events.txt**: Calendar event extraction prompt. Asks the AI to return JSON events. Region-specific regulatory inference rules (HSR 30-day periods, EC 25 working days, CMA 40 working days, etc.).
- **RESEARCH_CONTENT.txt**: Concatenation of deal overview + all SEC filing full text + uploaded doc text + calendar events + existing analysis. This is the primary data file.
- **README.txt**: Workflow instructions.

Prompt templates are stored in `custom_prompts` table, seeded from `utils/default_prompts.py` on first startup. Users can edit prompts via the API.

## What's Working (v2.1.0)

- ✅ Full deal CRUD with auto-CIK resolution
- ✅ SEC EDGAR fetcher (fetch button on Research tab)
- ✅ AI export ZIP (Export button on deal detail)
- ✅ Spread computation + fund settings
- ✅ Research list with filing badges, type filters, search
- ✅ Calendar event CRUD (flat table view)
- ✅ Regulatory filing CRUD (flat table view)
- ✅ 8 default prompt templates seeded on startup
- ✅ Dark theme UI

## What's NOT Working Yet (Migration Gaps)

See `MIGRATION_STATUS.md` for full details. The major remaining items:

1. **Calendar month grid view** — Currently a flat table. The old app had a full month grid with day cells, event badges, month navigation, event type filtering, and JSON import from AI output.

2. **Regulatory deadline computation** — Currently basic CRUD. The old app auto-computed statutory deadlines per jurisdiction (HSR 30 days, EC Phase I 25 working days, CMA 40 working days, etc.), tracked phase transitions with history, and synced deadlines to calendar events.

3. **Research file upload** — Currently no file upload. The old app supported PDF/DOCX/image upload with automatic text extraction (PyPDF2, python-docx, pytesseract OCR).

4. **Spreads inline editing** — Currently read-only table. The old app had click-to-edit cells for prices, multi-filter dropdowns, and more columns.

5. **Analysis page** — Currently API-only. The old app had a full UI for viewing/uploading analysis text and PDFs, with prompt preview panels.

## How to Run

```powershell
# Backend (Terminal 1)
cd backend
.\.venv\Scripts\Activate.ps1
python run.py                # → http://localhost:8000

# Frontend (Terminal 2)
cd frontend
npm run dev                  # → http://localhost:5173
```

Database: SQLite file at `backend/ma_dashboard_test.db` (auto-created on first run).

## Previous Project Reference

This is a migration from a Flask + Jinja2 + raw SQL app. The old project is NOT in this repo but may exist locally at `C:\Users\richters\Coding\merger-arb-dashboard-home-main\`. If you need to reference old implementations for features not yet migrated, check there.

Key old files worth referencing:
- `app/utils/file_processor.py` (277 lines) — PDF/DOCX text extraction
- `app/routes/calendar.py` — Month grid logic, JSON import
- `app/routes/regulatory.py` — Deadline computation, phase history, calendar sync
- `app/templates/calendar.html` — Month grid HTML/JS
- `app/utils/dedup.py` — Research deduplication logic

## Environment & Tooling

- **Python 3.12** — the user runs Windows with PowerShell
- **Node 18+** with npm
- **VS Code** as editor
- **Git + GitHub** for version control
- **No Docker** — runs directly on the machine
- **No CI/CD** — manual deployment
- **SQLite for dev** — no database server needed
