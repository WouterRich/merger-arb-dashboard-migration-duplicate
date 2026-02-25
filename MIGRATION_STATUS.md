# Migration Status

> Tracks feature parity between the old Flask app and this new FastAPI + React app.
> Last updated: 2026-02-25 (v5.0.0)

## ✅ Complete

| Feature | Notes |
|---------|-------|
| Deal CRUD | Create, read, update, delete with all fields |
| Deal list filtering | Multi-select dropdowns: Ticker, Status, Type, Region |
| Region color badges | NA=blue, EU=green, APAC=orange on both Deals and Spreads |
| Regulatory authority badges | Pending filings shown as colored badges on Deals page (FTC/DOJ, EC, CMA etc.) |
| Status defaults to Active | On both Deals and Spreads pages |
| Auto CIK resolution | Bloomberg ticker → SEC CIK on create/update. Fixed v5.0.0: normalise empty-string CIK to `None` before guard so lookup fires correctly |
| Spread computation | Deal-type-aware: gross/net spread, annualized return, implied probability |
| Funding by deal type | Cash = full long exposure; Stock = netted (zero); Combo = cash portion only |
| Borrow by deal type | Cash = none; Stock/Combo = borrow on short leg (stock_value × borrow_rate) |
| Break/downside by deal type | Cash = price level; Stock/Combo = spread level |
| Implied probability | `1 − net_spread / (net_spread + \|downside\|)` using net (not gross) |
| Position sizing | `max_shares = risk_per_deal_EUR / (\|downside\| × fx_rate)` with currency conversion |
| Carry components | Borrow cost, dividends, WHT, funding cost |
| Spread terms per deal | Cash/stock terms, scaling %, collar, dividends, FX |
| Spreads inline editing | Prices, expected close, spread-on-break (double-click) |
| Spreads multi-select filters | Ticker, Status, Type, Region with totals recalculation |
| Table alignment | `table-layout: fixed` + colgroup on SpreadsTable and DealTable |
| Native date pickers | Segment-based DateInput on all date fields: click MM/DD/YYYY independently; typing does not corrupt other segments (rewritten v5.0.0) |
| Fund settings | Fund size, risk per deal, base currency |
| Fund rates | Funding, WHT, FX rates by region — full CRUD |
| SEC EDGAR fetcher | Full filing fetch + exhibit scanning + text extraction |
| Filing badges + filters | Color-coded badges, type filter pills, search |
| 8-K classification | Auto-classify by item number |
| AI export ZIP | Region-specific prompts + RESEARCH_CONTENT.txt + uploaded_files/ |
| Default prompts | 8 templates seeded on startup (US/EU/UK/Intl × 2) |
| Prompt editing | Via Settings page |
| Calendar CRUD | Create, list, update, delete events with native date pickers |
| Calendar month grid | Month view with day cells, event badges, navigation |
| Calendar JSON import | Paste AI-generated JSON to bulk-create events |
| Regulatory CRUD | Create, list, update, delete filings |
| Regulatory deadline engine | 10 jurisdictions with auto-computed statutory deadlines |
| Regulatory phase history | Phase transitions tracked with timestamps |
| Regulatory Gantt v2 | Date axis, hover crosshair, tooltips, legend, phase bars, deadline markers |
| Upcoming deadlines sidebar | 360px, 14 items, phase labels, overdue highlighting |
| Regulatory view toggle | Table (sortable columns) ↔ Grouped-by-deal card view |
| Calendar ↔ Regulatory sync | Bidirectional: filing→calendar event, calendar edit→filing deadline |
| Research CRUD | Create, list, update, delete items |
| Research file upload | Upload PDF/DOCX/TXT/MD/CSV/HTML/PNG/JPG from Research tab; file indicator column; auto text extraction on upload |
| Research item edit modal | Edit button on each research row opens modal with all editable fields |
| SEC fetch freshness indicator | Color-coded "last fetch X days ago": green <3d, orange 3–14d, red >14d |
| Analysis tab | Notes textarea + PDF/DOCX upload + inline iframe viewer inside DealDetailPage |
| Table overflow fix | Removed `overflow-x: hidden` from AppLayout; DealTable uses `minWidth: 1000` so all columns + action buttons are visible |
| Font / number rendering | Switched numeric cells from Roboto Mono (slashed zero) to DM Sans + `font-variant-numeric: tabular-nums`; body font unchanged |
| Dark theme | Full light-theme UI with CSS variables (was incorrectly documented as dark; CSS uses light palette) |
| IT compliance | Typed schemas, centralized errors, logging, no `any`, connection pool |

## 🟡 Planned (Roadmap)

### 1. SpreadsTable overflow / column fix
**Priority: High** · **Effort: Small**

Apply the same `minWidth` and column redistribution that fixed `DealTable` to `SpreadsTable.tsx`.
The Spreads table has 20+ columns and currently has no explicit `minWidth`, causing the same
clipping issue on smaller screens.

### 2. Analysis Tab — Prompt Preview Panel
**Priority: Medium** · **Effort: Small**

Add a collapsible panel inside the Analysis tab showing which AI prompt template will be used
for the export (derived from `deal.region`). Show first 300 chars with an expand toggle and
a link to Settings to edit the template. No backend changes needed.

### 3. Price History Sparkline on Spreads Table
**Priority: Medium** · **Effort: Medium**

Inline SVG sparkline per deal row on the Spreads table showing net spread trend over the
last N price submissions. Data already stored in `DealPrice` table; API endpoint
`GET /spreads/prices/{deal_id}` already exists. Requires a new narrow column in SpreadsTable
and a price-history fetch per deal.

### 4. Portfolio Dashboard Home Page
**Priority: Medium** · **Effort: Medium**

New `DashboardPage.tsx` as the `/` landing route with:
- Summary cards: total active deals, weighted avg net spread (ann.), total exposure (EUR), pending regulatory filings
- Reuse existing `UpcomingDeadlines` component for the sidebar widget
- Deal status breakdown pills (Active N | Pending N | Closed N | Terminated N)
- Deals approaching outside date (expected_close < 60 days, sorted)
No new backend endpoints needed.

### 5. Deal Quick-Risk Flag
**Priority: Low** · **Effort: Small**

Manual Red / Yellow / Green indicator per deal. New `risk_flag` enum field on `Deal` model.
Inline-editable from the Deals table. Useful for quickly spotting high-risk positions.

### 6. Batch Export
**Priority: Low** · **Effort: Small**

"Export All Active Deals" button on the Deals page. Loops through active deals and triggers
`GET /export/{deal_id}` for each in sequence, prompting the browser to download each ZIP.
