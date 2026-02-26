# AI Context — Merger Arb Dashboard v5.1.0

> **Read this first.** This document is written specifically for AI assistants (Claude, ChatGPT, Copilot, etc.) to quickly understand this codebase and continue development effectively.

## What This Project Is

A **merger arbitrage research dashboard** used by a hedge fund analyst to track public M&A deals. The core workflow is:

1. **Create a deal** (target company + acquirer + deal terms + Bloomberg ticker)
2. **Fetch SEC filings** from EDGAR automatically (proxy statements, 8-Ks, merger agreements, etc.)
3. **Upload research documents** (PDFs, Word docs) for text extraction into the AI export
4. **Export everything** as an AI-ready ZIP (research content + pre-filled analysis prompts)
5. **Feed the export into ChatGPT/Claude** for deep regulatory analysis and calendar extraction
6. **Monitor spreads, regulatory timelines, and calendar events** as the deal progresses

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
- **CIK normalization**: when updating a deal, always normalize empty-string CIK fields (`""`) to `None` before the auto-resolution guard — otherwise the guard `not update_data.get("target_cik")` will not fire.

### Frontend
- **No component library** — custom CSS with CSS variables, light theme in `index.css`
- **Segment-based date input** — `DateInput.tsx` uses `onKeyDown`-driven segment editing (MM / DD / YYYY). Click a segment to select it, type digits to fill it. Do NOT replace with a plain `<input type="date">` wrapper — the segment behavior was specifically built to prevent accidental date corruption.
- **Table alignment** — `table-layout: fixed` with `<colgroup>` on wide tables (SpreadsTable, DealTable) to guarantee column alignment across thead/tbody/tfoot.
- **Numeric cell font** — `font-family: var(--font-body); font-variant-numeric: tabular-nums` on `td.num`. Do NOT switch back to a monospace font (Roboto Mono has slashed zeros that confused the user).
- **Shared components in `common/`**: `FilterDropdown` (multi-select), `DateInput` (segment-based), `StatusBadge`
- **Shared utilities in `utils/format.ts`**: `formatNumber`, `formatPct`, `formatDate`, `regionColor`, `authorityColor`, `statusColor`, `humanize`
- **Client-side filtering**: DealTable and SpreadsTable fetch all data, filter in browser with multi-select dropdowns. Status defaults to "active" only.
- **Totals recalculation**: SpreadsTable recomputes totals from filtered rows (not backend totals)
- **Region color badges**: NA=blue (#3b7dd8), EU=green (#2ea86f), APAC=orange (#e8760b), LATAM=purple (#8b5cf6), MEA=gold (#c99a2e)
- **Authority color badges**: Uses `authorityColor()` from format.ts — FTC/DOJ=blue, EC=green, CMA=orange, etc.

## Key Files You'll Edit Most

| File | Purpose |
|------|---------|
| `backend/app/utils/spread_calc.py` | Core spread math engine (deal-type-aware funding/borrow/break) |
| `backend/app/utils/deadline_calc.py` | 10-jurisdiction regulatory deadline computation |
| `backend/app/utils/regulatory_sync.py` | Filing → calendar event sync |
| `backend/app/api/routes/spreads.py` | Spread computation, fund settings, prices, rates |
| `backend/app/api/routes/regulatory.py` | Regulatory filings CRUD + deadline engine |
| `backend/app/api/routes/calendar.py` | Calendar CRUD + regulatory backpropagation |
| `backend/app/api/routes/deals.py` | Deal CRUD + auto-CIK |
| `frontend/src/components/spreads/SpreadsTable.tsx` | Main spreads view (filters, inline edit, totals, colgroup) |
| `frontend/src/components/deals/DealTable.tsx` | Main deals view (filters, inline edit, authority badges) |
| `frontend/src/components/regulatory/RegulatoryGantt.tsx` | Gantt timeline v2 (date axis, tooltips, hover) |
| `frontend/src/components/regulatory/RegulatoryTable.tsx` | Table + grouped views with sorting |
| `frontend/src/components/research/ResearchList.tsx` | Research list, file upload UI, edit modal |
| `frontend/src/components/common/DateInput.tsx` | Segment-based date picker (MM/DD/YYYY) |
| `frontend/src/utils/format.ts` | All formatting/color/date helpers |
| `frontend/src/index.css` | All styling (light theme, tables, Gantt, regulatory) |

## Spread Calculation Logic (v5.1.0)

The spread engine in `spread_calc.py` is deal-type-aware:

### Funding & Borrow
- **Cash deal**: fund full long position (`target_px × funding_rate × days/365`), no borrow
- **Stock deal**: long/short netted → no funding; borrow on short leg (`stock_value × borrow_rate × days/365`)
- **Combo deal**: fund cash portion only (`cash_terms × funding_rate × days/365`); borrow on short leg

### Break / Downside
- **Cash deal**: `spread_on_break` = price level target trades at if deal breaks → `downside = break − target_px`
- **Stock/Combo deal**: `spread_on_break` = gross spread level if deal breaks → `downside = gross_spread − break_spread`
- Both are negative when you lose money (normal case)

### Implied Probability
`impl_prob = 1 − net_spread / (net_spread + |downside|)` = `|downside| / (net_spread + |downside|)`

### Position Sizing
`max_shares = risk_per_deal_EUR / (|downside_per_share| × fx_rate)`

## Regulatory Engine (v5.1.0)

### Deadline Computation (`deadline_calc.py`)
- 10 jurisdictions with configurable presets (phases, calendar/working day types, day counts)
- Working day calculation excludes weekends; calendar day is straight addition
- Deadlines auto-computed on filing create, phase change, or filing date edit
- `deadline_is_manual = True` prevents auto-recomputation when user edits deadline directly

### Bidirectional Calendar Sync
- **Filing → Calendar**: `regulatory_sync.py` creates/updates events with `source="regulatory"`, `source_id=filing_id`
- **Calendar → Filing**: `calendar.py` PATCH route calls `_sync_date_to_filing()` when event has `source="regulatory"`
- **Delete propagation**: deleting calendar event clears linked filing's deadline/decision_date

### Gantt Timeline v2 (`RegulatoryGantt.tsx`)
- Current phase bar extends to filing's `statutory_deadline` (not stale history entry)
- Prior phases: hatched/striped fill; Current: solid authority color
- Date axis with auto-scaling ticks, hover crosshair, phase tooltips
- Deadline dashed lines with date labels, filing dots, completed checkmarks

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

## Dashboard Architecture (v5.1.0)

`DashboardPage.tsx` is the `/` landing route. It fetches three data sources simultaneously:
- `listDeals()` → deal status counts, approaching close (within 60 days)
- `getSpreadsOverview()` → `SpreadsTotals` (avg_ann_gross, avg_ann_net, gain_eur, avg_impl_prob) + `spreads[]` for Top 10
- `listCalendarEvents()` → next 7 days of upcoming events

**5 summary cards**: Active Deals · Avg Ann Gross % · Avg Ann Net % · Total Potential Gain · Avg Impl Prob

**Top 10 by Potential Gain** columns: Risk dot · Ticker (link) · Status badge · Ann Gross % · Ann Net % · Gain €

Risk dot colors: `#2ea86f` (green), `#f59e0b` (yellow), `#ef4444` (red); empty circle for unset.

## Risk Sort Pattern (v5.1.0)

Both `DealTable.tsx` and `SpreadsTable.tsx` support sorting by `risk_flag`:
```typescript
const RISK_ORDER: Record<string, number> = { green: 1, yellow: 2, red: 3 };
function riskSortVal(v: string | null) { return v ? (RISK_ORDER[v] ?? 99) : 0; }
```
Ascending sort: null/unset first → green → yellow → red.

`SpreadsTable` branches on `sortKey === "risk_flag"` before the generic comparator, since the generic one uses `(a as Record<string,unknown>)[sortKey]` which doesn't handle custom sort orders.

## Regulatory Inline Deadline Edit (v5.1.0)

In `RegulatoryTable.tsx`:
- `TableRow` has local `useState` for `editingDeadline` / `deadlineVal`
- Double-click the Deadline `<td>` → `DateInput` appears; Enter or blur commits via `onInlineDeadline(id, isoString | null)`
- ✎ icon shown when `filing.deadline_is_manual === true`
- `GroupedDeadlineField` is a separate named component (not inline in `.map()`) so it can have its own `useState`

API call from `RegulatoryPage.tsx`: `updateRegulatoryFiling(id, { deadline_override: isoString })` → sets `deadline_is_manual = true` on backend.

## What's Working (v5.1.0)

- ✅ Full deal CRUD with auto-CIK resolution (fixed: empty-string CIK normalization)
- ✅ Multi-select filter dropdowns on Deals and Spreads pages
- ✅ Regulatory authority badges on Deals page (only pending filings)
- ✅ Deal-type-aware spread computation (funding, borrow, break, downside)
- ✅ Implied probability using net spread: `1 − net / (net + |downside|)`
- ✅ Position sizing with EUR conversion: `risk_EUR / (|downside| × fx_rate)`
- ✅ Segment-based date input on ALL date fields (click segment, type digits independently)
- ✅ `table-layout: fixed` + colgroup on SpreadsTable and DealTable
- ✅ 10-jurisdiction regulatory deadline engine with phase history
- ✅ Gantt v2 with date axis, tooltips, hover crosshair, legends
- ✅ Calendar ↔ Regulatory bidirectional sync
- ✅ Upcoming deadlines sidebar (360px, 14 items)
- ✅ Table/grouped view toggle on regulatory page
- ✅ Regulatory inline deadline edit (double-click in table + grouped views; ✎ indicator for manual overrides)
- ✅ SEC EDGAR fetcher, AI export ZIP, calendar, research — all working
- ✅ Research file upload (PDF/DOCX/TXT/etc.) with auto text extraction
- ✅ Research item edit modal
- ✅ SEC fetch freshness color-coding (green/orange/red by age)
- ✅ Analysis tab: notes textarea, PDF upload, inline iframe viewer
- ✅ Analysis tab: prompt preview panel (shows template for deal's region)
- ✅ Table overflow fixed (SpreadsTable `minWidth`; DealTable `minWidth: 1000`)
- ✅ Numeric cell font: DM Sans + `tabular-nums` (no slashed zeros)
- ✅ Manual risk flag (Red/Yellow/Green cyclic dot) — inline-editable on Deals and Spreads tables
- ✅ Risk flag sortable on Deals and Spreads (RISK_ORDER: green=1, yellow=2, red=3)
- ✅ Portfolio Dashboard: 5 summary cards, approaching close table, Top 10 by potential gain, 7-day calendar widget
- ✅ `SpreadsTotals` type extended with `avg_ann_gross` and `avg_impl_prob`
- ✅ Light theme UI, all IT guidelines met

## What's NOT Working Yet (Roadmap)

See `MIGRATION_STATUS.md` for the full prioritised backlog. Summary:

1. **Price history sparkline** — SVG trend per deal on Spreads table (Medium, Medium effort)
2. **Batch export** — "Export All Active Deals" button (Low, Small effort)

## How to Run

```powershell
# Backend (Terminal 1)
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:create_app --factory --reload --port 8001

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
