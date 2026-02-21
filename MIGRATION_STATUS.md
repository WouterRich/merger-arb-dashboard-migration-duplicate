# Migration Status

> Tracks feature parity between the old Flask app and this new FastAPI + React app.
> Last updated: 2026-02-21 (v2.1.0)

## ✅ Complete

| Feature | Notes |
|---------|-------|
| Deal CRUD | Create, read, update, delete with all fields |
| Deal list filtering | Status + region filters |
| Auto CIK resolution | Bloomberg ticker → SEC CIK on create/update |
| Spread computation | Gross spread, annualized return, days to close |
| Spread terms per deal | Scaling %, financing, position sizing |
| Fund settings | AUM, risk-free rate, borrow rate |
| SEC EDGAR fetcher | Full filing fetch + exhibit scanning + text extraction |
| Filing badges + filters | Color-coded badges, type filter pills, search |
| AI export ZIP | Region-specific prompts + RESEARCH_CONTENT.txt |
| Default prompts | 8 templates seeded on startup (US/EU/UK/Intl × 2) |
| Calendar CRUD | Create, list, update, delete events |
| Regulatory CRUD | Create, list, update, delete filings |
| Research CRUD | Create, list, update, delete items |
| Custom prompt editing | API for viewing and editing prompt templates |
| Analysis API | Save/retrieve deal analysis text |
| Dark theme | Full dark UI with CSS variables |
| SQLModel + SQLite | All 10 models defined, test mode with SQLite |
| FastAPI architecture | App factory, router registration, lifespan hooks |
| Centralized logging | Structured logging with module context |
| Error handling | Global exception handlers, typed errors |
| TypeScript strict | All frontend types defined |

## 🔴 Not Started

### 1. Calendar Month Grid View
**Priority: High** · **Effort: Medium**

The old app rendered a full month calendar grid showing events on their actual dates. Current implementation is a flat table sorted by date.

What's needed:
- Month grid component (7 columns × ~5 rows) with day cells
- Event badges rendered inside day cells, color-coded by event type
- Month navigation (prev/next month, "today" button)
- Filter by deal and event type
- JSON import from AI output (paste JSON → bulk create events)
- Bulk delete per deal

Old reference: `app/templates/calendar.html`, `app/routes/calendar.py`

### 2. Regulatory Deadline Computation + Phase History
**Priority: High** · **Effort: Medium**

The old app auto-computed statutory deadlines based on jurisdiction and phase:
- US HSR: 30 calendar days from filing (30 days from substantial compliance if Second Request)
- EU EC: 25 working days Phase I, 90 working days Phase II
- UK CMA: 40 working days Phase 1, 24 weeks Phase 2
- 10 jurisdiction presets total (DOJ/FTC, EC, CMA, ACCC, JFTC, SAMR, etc.)
- Phase transition tracking with timestamps
- Calendar sync: regulatory deadlines auto-create/update calendar events
- Import from JSON (AI-generated regulatory filings)

The model already has all required fields (`phase_start_date`, `deadline_is_manual`, `phase_history`, `decision_date`). Only the computation logic and UI are missing.

Old reference: `app/routes/regulatory.py`, `app/templates/regulatory.html`

### 3. Research File Upload + Text Extraction
**Priority: Medium** · **Effort: Medium**

The old app supported uploading PDF, DOCX, and image files:
- File upload endpoint with secure filename handling
- Automatic text extraction: PyPDF2 for PDFs, python-docx for Word, pytesseract for images
- Extracted text stored in `research_items.text_content`
- Original file preserved in `uploads/` directory
- File included in AI export ZIP

The ResearchItem model already has `file_path`, `file_type`, `file_size` fields.

Old reference: `app/utils/file_processor.py` (277 lines)

### 4. Spreads Inline Editing + Filters
**Priority: Medium** · **Effort: Medium**

The old app had a richer spreads table:
- Click-to-edit cells for target price, acquirer price
- Multi-filter dropdowns (status, deal type, region, ticker)
- More columns (announcement date, expected close, days to close, scaling %)
- Price date tracking
- Export-ready formatting

### 5. Analysis Page UI
**Priority: Low** · **Effort: Small**

The old app had a dedicated analysis page per deal:
- View existing analysis text (rendered markdown)
- Upload analysis PDF or paste text
- Preview pre-filled prompts (deal analysis + calendar)
- Region label indicator
- Delete analysis

The API endpoints exist (`GET/PUT /analysis/{deal_id}`). Only the frontend page is missing.

### 6. Calendar ↔ Regulatory Sync
**Priority: Low** · **Effort: Small**

When regulatory filings are created/updated, their deadlines should auto-create or update calendar events. The CalendarEvent model has `source` and `source_id` fields for tracking which regulatory filing generated which event.

## Data Model Gaps

**None.** All SQLModel models include all fields from the old schema. The gaps are entirely in backend logic and frontend UI.

## Backend Utilities Still Needed

| Utility | Old Location | Lines | Purpose |
|---------|-------------|-------|---------|
| `file_processor.py` | `app/utils/file_processor.py` | 277 | PDF/DOCX/image upload + text extraction |
| `dedup.py` | `app/utils/dedup.py` | 130 | Research item deduplication helpers |

Already migrated:
- ✅ `sec_fetcher.py` (932 lines)
- ✅ `cik_lookup.py` (108 lines)
- ✅ `exporter.py` (445 lines)
- ✅ `default_prompts.py` (727 lines)
- ✅ `spread_calc.py`
