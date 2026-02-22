# Migration Status

> Tracks feature parity between the old Flask app and this new FastAPI + React app.
> Last updated: 2026-02-22 (v3.2.0)

## ✅ Complete

| Feature | Notes |
|---------|-------|
| Deal CRUD | Create, read, update, delete with all fields |
| Deal list filtering | Multi-select dropdowns: Ticker, Status, Type, Region |
| Region color badges | NA=blue, EU=green, APAC=orange on both Deals and Spreads |
| Regulatory authority badges | Pending filings shown as colored badges on Deals page (FTC/DOJ, EC, CMA etc.) |
| Status defaults to Active | On both Deals and Spreads pages |
| Auto CIK resolution | Bloomberg ticker → SEC CIK on create/update |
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
| Native date pickers | `<input type="date">` on all date fields: inline edits, forms, calendar |
| Fund settings | Fund size, risk per deal, base currency |
| Fund rates | Funding, WHT, FX rates by region — full CRUD |
| SEC EDGAR fetcher | Full filing fetch + exhibit scanning + text extraction |
| Filing badges + filters | Color-coded badges, type filter pills, search |
| 8-K classification | Auto-classify by item number |
| AI export ZIP | Region-specific prompts + RESEARCH_CONTENT.txt |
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
| Analysis API | Save/retrieve deal analysis text |
| Dark theme | Full dark UI with CSS variables |
| IT compliance | Typed schemas, centralized errors, logging, no `any`, connection pool |

## 🔴 Not Started

### 1. Research File Upload + Text Extraction
**Priority: Medium** · **Effort: Medium**

- File upload endpoint with secure filename handling
- Text extraction: PyPDF2 for PDFs, python-docx for Word, pytesseract for images
- The ResearchItem model already has `file_path`, `file_type`, `file_size` fields

### 2. Analysis Page UI
**Priority: Low** · **Effort: Small**

API endpoints exist (`GET/PUT /analysis/{deal_id}`). Need frontend page for viewing/uploading analysis text and PDFs, prompt preview panels.

## Backend Utilities Still Needed

| Utility | Purpose |
|---------|---------|
| `file_processor.py` | PDF/DOCX/image upload + text extraction |
| `dedup.py` | Research item deduplication helpers |

Already migrated:
- ✅ `sec_fetcher.py` (~820 lines)
- ✅ `cik_lookup.py`
- ✅ `exporter.py`
- ✅ `default_prompts.py`
- ✅ `spread_calc.py` (deal-type-aware funding/borrow/break)
- ✅ `deadline_calc.py` (10 jurisdictions)
- ✅ `regulatory_sync.py` (bidirectional calendar sync)
