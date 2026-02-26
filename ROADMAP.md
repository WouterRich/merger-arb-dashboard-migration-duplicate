# Feature Roadmap — v6.0 Candidates

> Prepared: 2026-02-26. These features are planned for after the MariaDB production deployment.
> Current version: v5.2.0 (all features complete, running on SQLite).

---

## Summary

| # | Feature | Priority | Effort | Requires backend? |
|---|---------|----------|--------|-------------------|
| 1 | Analytics / Charts Page | ★★★★★ | Large | Partial |
| 2 | Bulk Price Update Panel | ★★★★☆ | Medium | Small |
| 3 | Position Tracking + Real P&L | ★★★★☆ | Medium | Model change |
| 4 | Alert Thresholds on Spreads | ★★★☆☆ | Small | Small |
| 5 | Deal Detail Spread Chart | ★★★☆☆ | Small | Tiny |
| 6 | Regulatory Phase Progress Bars | ★★☆☆☆ | Small | None |

**Recommended first build after production deployment:** Features 1 (Analytics Page, charts 1A + 1B first) and 2 (Bulk Price Update). These deliver the most analyst value with no breaking model changes.

---

## Feature 1 — Analytics / Charts Page

**New tab: `/analytics`**

A dedicated page with 4 chart sections. Uses data already in the system.

### 1A — Risk/Return Scatter Plot *(pure frontend, no backend changes)*
- SVG scatter plot of all active deals
- X-axis: Ann Gross %, Y-axis: Impl Prob %
- Each dot = one deal; sized by gain_eur, colored by risk_flag (green/yellow/red)
- Hover tooltip: ticker, ann_gross, impl_prob, gain_eur, days to close
- Optional quadrant lines at configurable thresholds (e.g. 10% ann, 70% impl_prob)
- Data source: `GET /spreads/overview` (already fetched on dashboard)

### 1B — P&L Attribution Bar Chart *(pure frontend, no backend changes)*
- Horizontal bar chart — one row per active deal
- Bar length = gain_eur (EUR), sorted descending
- Color toggle: by deal type (Cash / Stock / Combo) or risk flag
- Total and top-3 concentration summary below chart
- Data source: `GET /spreads/overview`

### 1C — Carry Decomposition Chart *(small backend addition)*
- Stacked horizontal bar per deal: gross_spread → −funding_cost → −borrow_cost → +dividends = net_spread
- Shows which deals are "carry-heavy" vs "spread-pure"
- **Backend**: add `funding_cost_ann`, `borrow_cost_ann`, `div_income_ann` fields to `SpreadRowResponse`
  (already computed in `compute_spreads()`, just not exposed via the API)

### 1D — Portfolio Spread History *(new backend endpoint)*
- Multi-line SVG chart: ann_gross % over time, one line per active deal + portfolio average
- Toggle: individual deal lines / portfolio average only
- Interactive: click line to highlight/dim others
- **Backend**: new `GET /spreads/history` endpoint — fetches DealPrice history for all active deals
  in one query, computes ann_gross per price point, returns aligned time series
- Much more efficient than N parallel frontend sparkline fetches

### Implementation files
| File | Change |
|------|--------|
| `frontend/src/pages/AnalyticsPage.tsx` | New page (pure SVG charts) |
| `frontend/src/App.tsx` | Add `/analytics` route |
| `frontend/src/components/layout/Sidebar.tsx` | Add nav link |
| `backend/app/api/routes/spreads.py` | Add `GET /spreads/history` endpoint |
| `backend/app/api/schemas/spread.py` | Add carry fields to `SpreadRowResponse` |

---

## Feature 2 — Bulk Price Update Panel

**Daily workflow improvement: enter all prices in one screen instead of per-deal**

### What it does
- "Update Prices" button in Spreads page toolbar
- Modal with one row per active deal: `Ticker | Last Px (ref) | Target Px | Acq Px`
- Single shared date field at top (defaults to today)
- Submit all → batch upsert → spreads table refreshes

### Backend
New endpoint `POST /spreads/prices/bulk`:
```python
class BulkPriceItem(BaseModel):
    deal_id: int
    target_price: float
    acquirer_price: float | None
    price_date: date

@router.post("/prices/bulk")
async def bulk_upsert_prices(items: list[BulkPriceItem], session):
    # For each item: upsert DealPrice (same logic as single /prices/{deal_id})
    # Return {"updated": N}
```

### Implementation files
| File | Change |
|------|--------|
| `frontend/src/components/spreads/BulkPriceModal.tsx` | New modal component |
| `frontend/src/pages/SpreadsPage.tsx` | Add "Update Prices" button |
| `frontend/src/api/spreads.ts` | Add `bulkUpdatePrices()` function |
| `backend/app/api/routes/spreads.py` | Add `POST /prices/bulk` endpoint |
| `backend/app/api/schemas/spread.py` | Add `BulkPriceItem` + response schema |

---

## Feature 3 — Position Tracking + Real P&L

**Track actual shares held per deal to compute real exposure and P&L**

This is the "Net Exposure" item from the v5.x roadmap. Planned after MariaDB deployment.

### What it does
- `current_shares` field per deal (entered via inline edit in SpreadsTable, same pattern as other cells)
- When set: `actual_gain_eur = net_spread × current_shares × fx_rate`
- When set: `actual_risk_eur = |downside| × current_shares × fx_rate`
- `utilization_pct = current_shares / max_shares × 100` (% of maximum position used)
- Dashboard summary card: shows actual vs theoretical gain

### Backend
- Add `current_shares: int | None` to `Deal` model (one DB migration)
- Extend `SpreadRowResponse` with `actual_gain_eur`, `actual_risk_eur`, `utilization_pct`

### Implementation files
| File | Change |
|------|--------|
| `backend/app/models/deal.py` | Add `current_shares` field |
| `backend/app/api/schemas/spread.py` | Add computed position fields to `SpreadRowResponse` |
| `backend/app/api/routes/spreads.py` | Populate new fields in overview endpoint |
| `frontend/src/components/spreads/SpreadsTable.tsx` | Add "Pos." column, inline edit |
| `frontend/src/pages/DashboardPage.tsx` | Update summary card |

---

## Feature 4 — Alert Thresholds on Spreads

**Visual warning when a deal's spread moves outside acceptable bounds**

### What it does
- Per-deal thresholds stored in `SpreadTerms`:
  - `alert_min_ann_gross` — warn if ann_gross drops below (e.g. 8%)
  - `alert_max_break_prob` — warn if break_prob (= 1 − impl_prob) exceeds (e.g. 30%)
- SpreadsTable: row gets orange/amber left-border when any threshold breached
- SpreadTermsForm: two optional number fields for configuration
- Dashboard: banner showing "N deals outside thresholds" when any breach exists

### Implementation files
| File | Change |
|------|--------|
| `backend/app/models/spread_terms.py` | Add two alert fields |
| `frontend/src/components/spreads/SpreadTermsForm.tsx` | Add alert fields to form |
| `frontend/src/components/spreads/SpreadsTable.tsx` | Row highlight logic |
| `frontend/src/pages/DashboardPage.tsx` | Alert banner |

---

## Feature 5 — Deal Detail Spread Chart

**Full-size spread history chart inside DealDetailPage (vs tiny 64×22 sparkline)**

### What it does
- Spread Terms tab in DealDetailPage gets a full chart (≈ 500 × 180px SVG)
- Two lines: ann_gross (primary) and ann_net (dashed, lighter)
- X-axis date labels, Y-axis % labels, hover crosshair with values
- Data: `GET /spreads/sparkline/{deal_id}?limit=60` (endpoint already exists)
- **Small backend addition**: add `ann_net: float | None` to `SparklinePointResponse`

### Implementation files
| File | Change |
|------|--------|
| `backend/app/api/schemas/spread.py` | Add `ann_net` to `SparklinePointResponse` |
| `backend/app/api/routes/spreads.py` | Populate `ann_net` in sparkline endpoint |
| `frontend/src/pages/DealDetailPage.tsx` | Render full chart in Spread Terms tab |

---

## Feature 6 — Regulatory Phase Progress Bars

**Visual progress indicator showing how far each deal is through its regulatory phase**

### What it does
- Each filing row in RegulatoryTable gets a thin horizontal progress bar
- Width = `days_since_phase_start / typical_phase_duration`
- Color: green (on-track) → amber (extended) → red (well past deadline)
- Tooltip: "Day 38 of ~90 day Phase 2"
- `phase_start_date` is already stored per filing

### Implementation files
| File | Change |
|------|--------|
| `frontend/src/components/regulatory/RegulatoryTable.tsx` | Add progress bar cell |

---

## Available Data Reference

The following data is already stored and can power these features without new data collection:

| Data | Table | Notes |
|------|-------|-------|
| Historical prices (target + acquirer) | `DealPrice` | Grows daily; used for sparklines |
| Spread metrics (gross, net, ann, impl_prob, gain_eur) | Computed by `compute_spreads()` | All available per price point |
| Carry components (funding, borrow, dividends) | Computed by `compute_spreads()` | Not yet exposed in API response |
| Regulatory phase history + dates | `RegulatoryFiling.phase_history` | JSON blob per filing |
| Fund settings + rates | `FundSettings`, `FundRate` | Used in all spread calculations |
