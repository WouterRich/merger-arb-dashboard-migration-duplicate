# Migration Status

> Tracks feature parity between the old Flask app and this new FastAPI + React app.
> Last updated: 2026-02-26 (v5.2.0)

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
| Analysis tab prompt preview | Collapsible panel showing which AI prompt template fires for the deal's region (first 300 chars + expand toggle + Settings link) |
| Table overflow fix | Removed `overflow-x: hidden` from AppLayout; DealTable uses `minWidth: 1000`; SpreadsTable uses `minWidth` for all 20+ columns |
| Font / number rendering | Switched numeric cells from Roboto Mono (slashed zero) to DM Sans + `font-variant-numeric: tabular-nums`; body font unchanged |
| Dark theme | Full light-theme UI with CSS variables (was incorrectly documented as dark; CSS uses light palette) |
| IT compliance | Typed schemas, centralized errors, logging, no `any`, connection pool |
| Deal risk flag | Manual Red / Yellow / Green indicator per deal. `risk_flag` enum on `Deal` model; cyclic inline-edit (click dot to cycle); visible on Deals and Spreads tables |
| Risk flag sortable | Sortable Risk column on both DealTable and SpreadsTable. Sort order: null first → green → yellow → red (RISK_ORDER mapping) |
| Regulatory inline deadline edit | Double-click any Deadline cell in table or grouped view to edit in place. DateInput with Enter/blur commit, Escape cancel. ✎ indicator when deadline is manually overridden (`deadline_is_manual = true`) |
| SpreadsTotals type | Extended frontend `SpreadsTotals` with `avg_ann_gross: number \| null` and `avg_impl_prob: number \| null` to match backend response |
| Ann Gross sparkline | New `Trend` column in SpreadsTable showing 30-point SVG polyline of ann_gross % history per deal. Backend: `GET /spreads/sparkline/{deal_id}`. Green if spread improved, red if worsened. `SparklineCell` lazily fetches after mount. |
| Top Movers widget | Dashboard card showing biggest 1D/1W/1M ann_gross % changes per deal. Backend: `GET /spreads/movers`. Tab pills toggle period; colored delta cells (green/red). |
| Dashboard visualization row | 3 new cards between summary cards and main content: Risk Distribution stacked bar, Deal Type Mix stacked bar, Region Breakdown SVG donut. Shared `#/€` notional toggle. |
| Dashboard approaching close | Configurable 30/60/90-day window (pill toggle); urgency left-border on rows (red ≤14d, amber ≤30d); scrollable table with sticky header. |
| Dashboard show-more toggle | "Top by Potential Gain" shows 10 rows by default; "Show all N / Show less" button when portfolio exceeds 10 deals. |
| Weighted avg implied prob | 5th summary card now shows `Σ(impl_prob × gain_eur) / Σ(gain_eur)` instead of simple average. |
| Regulatory deadlines widget | `UpcomingDeadlines` component reused in right column of Dashboard (below 7-day events). Scrollable, max 12 items. |
| Calendar event title links | Event titles in the 7-day calendar widget are clickable `<Link>` to the deal detail page. |
| Dashboard responsive layout | Right column uses `position: sticky; top: 24px`. All table sections have scroll containers with sticky headers. Scales gracefully with more data. |
| Portfolio Dashboard | Complete dashboard at `/` — 5 summary cards, viz row (risk/type/region), status pills, approaching-close (configurable), top movers (1D/1W/1M), top-by-gain (show-more), 7-day events + regulatory deadlines (sticky right column) |

## 🟡 Planned (Roadmap)

### 1. Net Exposure Tracking
**Priority: Medium** · **Effort: Medium** · **Blocked: needs MariaDB deploy**

Add a `current_position` field to `Deal` (number of shares currently held). Use it to compute actual risk/gain based on real position size, not just theoretical max. Planned for when the production MariaDB database is deployed.

### 2. Batch Export
**Priority: Low** · **Effort: Small**

"Export All Active Deals" button on the Deals page. Loops through active deals and triggers
`GET /export/{deal_id}` for each in sequence, prompting the browser to download each ZIP.
