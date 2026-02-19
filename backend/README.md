# M&A Merger Arb Dashboard — Backend (v2.0)

FastAPI + MariaDB + SQLModel rewrite of the Flask/SQLite backend.

## Architecture

```
backend/
├── app/
│   ├── api/
│   │   ├── routes/          # FastAPI route handlers (one file per domain)
│   │   │   ├── deals.py     # Deal CRUD
│   │   │   ├── spreads.py   # Spread terms, prices, fund settings, overview
│   │   │   ├── research.py  # Research items CRUD
│   │   │   ├── calendar.py  # Calendar events CRUD
│   │   │   ├── regulatory.py # Regulatory filings CRUD
│   │   │   └── analysis.py  # Deal analysis & custom prompts
│   │   └── schemas/         # Pydantic request/response models
│   │       ├── deal.py      # Deal schemas
│   │       ├── spread.py    # Spread, price, fund schemas + SpreadResult
│   │       └── common.py    # Research, calendar, regulatory, analysis schemas
│   ├── core/
│   │   ├── config.py        # Settings from environment variables
│   │   ├── database.py      # Engine, connection pool, session dependency
│   │   ├── exceptions.py    # Centralized error handling + middleware
│   │   └── logging.py       # Centralized logger (import and use anywhere)
│   ├── models/              # SQLModel table definitions (10 tables)
│   │   ├── deal.py          # deals table (parent entity)
│   │   ├── research_item.py # research_items table
│   │   ├── calendar_event.py # calendar_events table
│   │   ├── deal_analysis.py # deal_analysis table
│   │   ├── custom_prompt.py # custom_prompts table
│   │   ├── regulatory_filing.py # regulatory_filings table
│   │   ├── spread_terms.py  # spread_terms table
│   │   ├── deal_price.py    # deal_prices table
│   │   ├── fund_settings.py # fund_settings table
│   │   └── fund_rate.py     # fund_rates table
│   ├── utils/
│   │   └── spread_calc.py   # Spread calculation engine (preserved logic)
│   └── main.py              # FastAPI app factory
├── run.py                   # Entry point: python run.py
├── setup_db.sql             # MariaDB database/user creation
├── .env.example             # Environment variable template
├── requirements.txt         # pip dependencies
└── pyproject.toml           # Project metadata
```

## IT Requirements Addressed

| Requirement | Implementation |
|---|---|
| FastAPI instead of Flask | `app/main.py` — FastAPI app with async lifespan |
| MariaDB instead of SQLite | `app/core/database.py` — `mysql+pymysql://` engine |
| SQLModel ORM with models, PK/FK, constraints | `app/models/` — 10 model files with types, relationships, indexes |
| Connection pooling | `app/core/database.py` — `pool_size=5`, `max_overflow=10`, `pool_pre_ping` |
| Typed structures (dataclasses, TypedDict) | `SpreadResult` and `CarryComponents` as frozen dataclasses |
| Built-in type hints (list, dict, not List, Dict) | Used throughout — `list[str]`, `dict[str, float]`, `int \| None` |
| Centralized error handling | `app/core/exceptions.py` — `AppError` hierarchy + middleware |
| Centralized logging | `app/core/logging.py` — `from app.core.logging import logger` anywhere |
| Good naming, DRY, clear control flow | Routes delegate to helpers, schemas shared, no raw SQL |

## Setup

### 1. MariaDB

```bash
# Install MariaDB (if not present)
# Windows: https://mariadb.org/download/
# macOS: brew install mariadb
# Linux: sudo apt install mariadb-server

# Create database and user
mysql -u root -p < setup_db.sql
```

### 2. Python environment

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate        # Windows
# source .venv/bin/activate   # macOS/Linux

pip install -r requirements.txt
```

### 3. Configuration

```bash
cp .env.example .env
# Edit .env — set DB_PASSWORD to your MariaDB password
```

### 4. Run

```bash
python run.py
```

The API starts at `http://localhost:8000`. Interactive docs at `/docs`.

Tables are auto-created on first startup via SQLModel.

## API Endpoints

All routes are prefixed with `/api/v1`.

### Deals
- `GET    /api/v1/deals` — List deals (filter by ?status=active&region=NA)
- `GET    /api/v1/deals/{id}` — Get deal
- `POST   /api/v1/deals` — Create deal
- `PATCH  /api/v1/deals/{id}` — Partial update
- `DELETE /api/v1/deals/{id}` — Delete (cascades)

### Spreads
- `GET    /api/v1/spreads/overview` — Computed spreads table
- `GET    /api/v1/spreads/terms/{deal_id}` — Get spread terms
- `PUT    /api/v1/spreads/terms/{deal_id}` — Create/update terms
- `DELETE /api/v1/spreads/terms/{deal_id}` — Delete terms
- `PATCH  /api/v1/spreads/terms/{deal_id}/quick` — Inline field update
- `POST   /api/v1/spreads/prices/{deal_id}` — Submit prices
- `GET    /api/v1/spreads/prices/{deal_id}` — Price history
- `GET    /api/v1/spreads/fund-settings` — Get fund settings
- `PUT    /api/v1/spreads/fund-settings` — Update fund settings
- `GET    /api/v1/spreads/fund-rates` — List rates
- `POST   /api/v1/spreads/fund-rates` — Create rate
- `PUT    /api/v1/spreads/fund-rates/{id}` — Update rate
- `DELETE /api/v1/spreads/fund-rates/{id}` — Delete rate

### Research
- `GET    /api/v1/research/{deal_id}` — List items for deal
- `POST   /api/v1/research/{deal_id}` — Add item
- `PATCH  /api/v1/research/{id}` — Update item
- `DELETE /api/v1/research/{id}` — Delete item

### Calendar
- `GET    /api/v1/calendar` — List events (filter by ?deal_id=&event_type=)
- `POST   /api/v1/calendar` — Create event
- `PATCH  /api/v1/calendar/{id}` — Update event
- `DELETE /api/v1/calendar/{id}` — Delete event

### Regulatory
- `GET    /api/v1/regulatory` — List filings (filter by ?deal_id=&status=)
- `POST   /api/v1/regulatory` — Create filing
- `PATCH  /api/v1/regulatory/{id}` — Update filing
- `DELETE /api/v1/regulatory/{id}` — Delete filing

### Analysis & Prompts
- `GET    /api/v1/analysis/{deal_id}` — Get analysis
- `PUT    /api/v1/analysis/{deal_id}` — Save analysis
- `GET    /api/v1/prompts` — List prompts
- `GET    /api/v1/prompts/{key}` — Get prompt
- `PATCH  /api/v1/prompts/{key}` — Update prompt

### Health
- `GET    /health` — Health check
