# Migration Status

> Tracks feature parity between the old Flask app and this new FastAPI + React app.
> Last updated: 2026-02-22 (v3.0.0)

## ✅ Complete

| Feature | Notes |
|---------|-------|
| Deal CRUD | Create, read, update, delete with all fields |
| Deal list filtering | Multi-select dropdowns: Ticker, Status, Type, Region |
| Region color badges | NA=blue, EU=green, APAC=orange on both Deals and Spreads |
| Status defaults to Active | On both Deals and Spreads pages |
| Auto CIK resolution | Bloomberg ticker → SEC CIK on create/update |
| Spread computation | Gross/net spread, annualized return, implied probability |
| Carry components | Borrow cost, dividends, WHT, funding cost |
| Spread terms per deal | Cash/stock terms, scaling %, collar, dividends, FX |
| Spreads inline editing | Prices, expected close, spread-on-break (double-click) |
| Spreads multi-select filters | Ticker, Status, Type, Region with totals recalculation |
| Fund settings | Fund size, risk per deal, base currency |
| Fund rates | Funding, WHT, FX rates by region — full CRUD |
| Position sizing | Max shares, scaled shares, gain/risk in EUR |
| SEC EDGAR fetcher | Full filing fetch + exhibit scanning + text extraction |
| Filing badges + filters | Color-coded badges, type filter pills, search |
| 8-K classification | Auto-classify by item number |
| AI export ZIP | Region-specific prompts + RESEARCH_CONTENT.txt |
| Default prompts | 8 templates seeded on startup (US/EU/UK/Intl × 2) |
| Prompt editing | Via Settings page |
| Calendar CRUD | Create, list, update, delete events |
| Calendar month grid | Month view with day cells, event badges, navigation |
| Calendar JSON import | Paste AI-generated JSON to bulk-create events |
| Regulatory CRUD | Create, list, update, delete filings |
| Research CRUD | Create, list, update, delete items |
| Analysis API | Save/retrieve deal analysis text |
| Dark theme | Full dark UI with CSS variables |
| IT compliance | Typed schemas, centralized errors, logging, no `any`, connection pool |

## 🔴 Not Started

### 1. Regulatory Deadline Computation + Phase History
**Priority: High** · **Effort: Medium**

Auto-compute statutory deadlines per jurisdiction:
- US HSR: 30 calendar days from filing
- EU EC: 25 working days Phase I, 90 working days Phase II
- UK CMA: 40 working days Phase 1, 24 weeks Phase 2
- 10 jurisdiction presets total
- Phase transition tracking with timestamps
- Calendar sync: deadlines auto-create/update calendar events
- Import from JSON

The model already has all required fields. Only computation logic and UI are missing.

### 2. Research File Upload + Text Extraction
**Priority: Medium** · **Effort: Medium**

- File upload endpoint with secure filename handling
- Text extraction: PyPDF2 for PDFs, python-docx for Word, pytesseract for images
- The ResearchItem model already has `file_path`, `file_type`, `file_size` fields

### 3. Analysis Page UI
**Priority: Low** · **Effort: Small**

API endpoints exist (`GET/PUT /analysis/{deal_id}`). Need frontend page for viewing/uploading analysis text and PDFs, prompt preview panels.

### 4. Calendar ↔ Regulatory Sync
**Priority: Low** · **Effort: Small**

Regulatory deadlines should auto-create/update calendar events. CalendarEvent model has `source` and `source_id` fields ready.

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
- ✅ `spread_calc.py`
