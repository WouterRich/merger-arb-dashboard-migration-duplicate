# M&A Merger Arb Dashboard — Frontend

React TypeScript SPA for the merger arbitrage dashboard. Calls the FastAPI backend via `/api/v1`.

## Setup

```bash
cd frontend
npm install
npm run dev
```

The dev server starts at `http://localhost:5173`. Vite proxies `/api` requests to `http://localhost:8000` (the FastAPI backend).

## Architecture

```
src/
├── api/           # Typed API client (axios) + service modules per domain
├── components/    # Reusable UI components organized by domain
│   ├── common/    # LoadingSpinner, ErrorAlert, Modal, StatusBadge, ConfirmDialog
│   ├── layout/    # AppLayout, Sidebar
│   ├── deals/     # DealTable, DealForm
│   ├── spreads/   # SpreadsTable, SpreadTermsForm, FundSettingsPanel
│   ├── research/  # ResearchList, ResearchForm
│   ├── calendar/  # CalendarView, EventForm
│   └── regulatory/# RegulatoryTable, FilingForm
├── hooks/         # useApi data-fetching hook
├── pages/         # Route-level page components
├── types/         # TypeScript interfaces mirroring backend Pydantic schemas
└── utils/         # Formatting helpers (numbers, dates, percentages, colours)
```

## IT Requirements Coverage

| Requirement | Implementation |
|---|---|
| React TypeScript | Vite + React 19 + TypeScript strict mode |
| Proper types/interfaces | `src/types/` — every API entity fully typed, no `any` |
| Structured routing | react-router-dom v7 with nested layout routes |
| Standardised API calls | Centralized axios instance with typed service functions |
| Component architecture | Domain-organized components with clear separation |
| npm package manager | `package.json` with npm scripts |

## Pages

- **Deals** (`/`) — List, filter, create deals. Click a row to see detail.
- **Deal Detail** (`/deals/:dealId`) — Overview, research, calendar, regulatory tabs.
- **Spreads** (`/spreads`) — Computed spreads overview table + fund settings panel.
- **Calendar** (`/calendar`) — All events across deals, sorted by date.
- **Regulatory** (`/regulatory`) — All regulatory filings across deals.
- **Settings** (`/settings`) — Custom prompt templates management.

## Build for Production

```bash
npm run build
# Output in dist/ — serve with any static file server
```
