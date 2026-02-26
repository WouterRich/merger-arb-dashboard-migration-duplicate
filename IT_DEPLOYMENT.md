# IT Deployment & Operations Manual

> M&A Merger Arb Dashboard — Production Setup Guide
> Version: 5.2.0 · Prepared: 2026-02-26
>
> This document is for the IT/infrastructure team. It covers everything needed to:
> - Deploy the dashboard on internal infrastructure for multi-user access
> - Configure live data feeds (prices, FX rates, dividends, withholding taxes)
> - Set up daily automation

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Infrastructure Deployment](#2-infrastructure-deployment)
3. [Database Migration: SQLite → MariaDB](#3-database-migration-sqlite--mariadb)
4. [Multi-User Network Setup](#4-multi-user-network-setup)
5. [Daily Price Updates](#5-daily-price-updates)
6. [Fund Rates: Funding, WHT, FX](#6-fund-rates-funding-wht-fx)
7. [Withholding Tax Import](#7-withholding-tax-import)
8. [Currency (FX) Rate Updates](#8-currency-fx-rate-updates)
9. [Bloomberg Ticker → Country ISO](#9-bloomberg-ticker--country-iso)
10. [Dividend Auto-Import](#10-dividend-auto-import)
11. [Backup & Maintenance](#11-backup--maintenance)

---

## 1. Architecture Overview

```
Analyst browsers  ─────────────────────────────────────────────┐
(Chrome / Edge)                                                 │
        │                                                       │
        │  HTTP (LAN or VPN)                                    │
        ▼                                                       │
┌─────────────────────────────────────────────┐                │
│  Nginx / IIS (Reverse Proxy)                │                │
│  Port 80 / 443                              │                │
│  ┌──────────────────────────────────────┐   │                │
│  │ Vite static build (React SPA)        │   │                │
│  │ served from /dist                    │   │                │
│  │ /api  → proxied to FastAPI :8001     │   │                │
│  └──────────────────────────────────────┘   │                │
└─────────────────────────────────────────────┘                │
        │                                                       │
        │  localhost:8001                                       │
        ▼                                                       │
┌─────────────────────────────────────────────┐                │
│  FastAPI (Uvicorn)                          │                │
│  python -m uvicorn app.main:create_app      │                │
│    --factory --port 8001 --workers 4        │                │
└─────────────────────────────────────────────┘                │
        │                                                       │
        │  TCP (MariaDB protocol)                               │
        ▼                                                       │
┌─────────────────────────────────────────────┐                │
│  MariaDB 10.6+                              │                │
│  Database: ma_dashboard                     │                │
│  User: ma_dashboard                         │                │
└─────────────────────────────────────────────┘                │
```

The frontend is a compiled React SPA (single HTML + JS bundle). It should be served as static
files by the same reverse proxy that forwards API calls to the Python backend.

---

## 2. Infrastructure Deployment

### 2.1 Requirements

| Component | Minimum | Recommended |
|-----------|---------|-------------|
| OS | Windows Server 2019 / Ubuntu 20.04 | Windows Server 2022 / Ubuntu 22.04 |
| CPU | 2 cores | 4 cores |
| RAM | 4 GB | 8 GB |
| Disk | 20 GB | 50 GB (for price history growth) |
| Python | 3.11 | 3.12 |
| Node.js | 18 | 20 (build only — not needed at runtime) |
| MariaDB | 10.6 | 10.11 LTS |

### 2.2 Install backend dependencies

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Linux
# .\.venv\Scripts\Activate.ps1    # Windows PowerShell

pip install -r requirements.txt
```

### 2.3 Build the frontend

Build once on the server (or CI pipeline). Requires Node.js only at build time.

```bash
cd frontend
npm install
npm run build
# Output: frontend/dist/  (static files to serve)
```

### 2.4 Environment variables

Create `backend/.env`:

```ini
# Switch to MariaDB
TEST_MODE=false

# MariaDB connection
DB_HOST=localhost       # or IP of MariaDB server
DB_PORT=3306
DB_USER=ma_dashboard
DB_PASSWORD=<strong-password>
DB_NAME=ma_dashboard

# Optional
DEBUG=false
```

### 2.5 Start the backend

**Linux (systemd service — recommended):**

```ini
# /etc/systemd/system/ma-dashboard.service
[Unit]
Description=M&A Dashboard FastAPI Backend
After=network.target mariadb.service

[Service]
User=www-data
WorkingDirectory=/opt/ma-dashboard/backend
Environment="PATH=/opt/ma-dashboard/backend/.venv/bin"
ExecStart=/opt/ma-dashboard/backend/.venv/bin/uvicorn app.main:create_app \
  --factory --port 8001 --workers 4 --no-access-log
Restart=always

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable ma-dashboard
sudo systemctl start ma-dashboard
```

**Windows (NSSM / Task Scheduler):**

Use NSSM (Non-Sucking Service Manager) to run:
```
.venv\Scripts\uvicorn.exe app.main:create_app --factory --port 8001 --workers 4
```
from the `backend\` directory.

---

## 3. Database Migration: SQLite → MariaDB

### 3.1 Create the MariaDB database and user

```sql
CREATE DATABASE ma_dashboard CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'ma_dashboard'@'localhost' IDENTIFIED BY '<strong-password>';
GRANT ALL PRIVILEGES ON ma_dashboard.* TO 'ma_dashboard'@'localhost';
FLUSH PRIVILEGES;
```

### 3.2 Initialize the schema

The app creates tables automatically on first startup using SQLModel's `create_all()`.

Start the backend once with `TEST_MODE=false` and the tables will be created:

```bash
cd backend
source .venv/bin/activate
uvicorn app.main:create_app --factory --port 8001
# Wait for "Application startup complete" then Ctrl+C
```

### 3.3 Migrate existing SQLite data (optional)

If there is existing data in `ma_dashboard_test.db` to migrate to MariaDB:

```bash
# Install migration helper
pip install sqlite-to-mysql

# Dump SQLite to SQL
sqlite3 ma_dashboard_test.db .dump > dump.sql

# Import into MariaDB (may need manual fixes for type differences)
mysql -u ma_dashboard -p ma_dashboard < dump.sql
```

**Alternative (recommended):** Use the app's API endpoints to re-enter deals. Given the small
number of active deals (typically < 50), manual re-entry is safer than a DB migration.

### 3.4 History accumulation — why it matters

The `DealPrice` table grows by one row per deal per day. This history powers:
- Ann_gross sparkline trend charts (SpreadsTable Trend column)
- Top Movers widget (1D / 1W / 1M deltas)
- Future Analytics page portfolio history chart

**Start populating prices from Day 1** — even if just manually — so history builds up.

---

## 4. Multi-User Network Setup

### 4.1 Nginx reverse proxy (recommended on Linux)

```nginx
# /etc/nginx/sites-available/ma-dashboard
server {
    listen 80;
    server_name ma-dashboard.yourcompany.com;

    # Serve the React SPA
    root /opt/ma-dashboard/frontend/dist;
    index index.html;

    # All /api calls go to FastAPI backend
    location /api/ {
        proxy_pass http://127.0.0.1:8001;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_read_timeout 60s;
    }

    # SPA fallback — serve index.html for all non-file routes
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/ma-dashboard /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

### 4.2 IIS (Windows)

1. Install IIS with URL Rewrite module
2. Point a site to `frontend\dist\` folder
3. Add Application Request Routing → proxy `/api/*` → `http://localhost:8001/api/*`
4. Add URL Rewrite rule: all requests not matching a file → serve `index.html`

### 4.3 Access control

The app has no built-in authentication. Options:
- **Simple**: restrict to office LAN / VPN only (firewall rule)
- **Basic auth**: add `nginx` basic auth (`htpasswd`) as a quick layer
- **SSO**: if required, add a reverse proxy with OAuth2/LDAP (e.g. `oauth2-proxy`)

### 4.4 Connection pool configuration

The backend uses a connection pool (configured in `backend/app/core/database.py`).
For 5–10 simultaneous users the defaults are fine. For larger teams, increase:
```python
# In database.py
engine = create_engine(url, pool_size=10, max_overflow=20)
```

---

## 5. Daily Price Updates

### 5.1 Current behavior

Prices are currently entered manually per deal (double-click inline in SpreadsTable, or via
the deal detail page). There is no automated price feed yet.

### 5.2 Option A — Bulk price entry via UI (near-term, no dev needed)

A "Bulk Price Update" feature (ROADMAP.md Feature 2) can be added by the development team.
Until then, end-of-day prices can be entered deal-by-deal in 2–5 minutes for a typical portfolio.

### 5.3 Option B — Bloomberg BLPAPI scheduled script (recommended for production)

Create a Python script `scripts/price_update.py` that:
1. Fetches all active deals from the API (`GET /api/v1/deals?status=active`)
2. For each deal, calls Bloomberg `BDP(ticker, "LAST_PRICE")` for target and acquirer
3. POSTs prices to the API (`POST /api/v1/spreads/prices/{deal_id}`)

```python
# scripts/price_update.py (skeleton — requires blpapi SDK)
import requests
import blpapi
from datetime import date

API_BASE = "http://localhost:8001/api/v1"

def get_active_deals():
    return requests.get(f"{API_BASE}/deals", params={"status": "active"}).json()

def get_bloomberg_price(ticker: str) -> float | None:
    # Use blpapi BDP to get LAST_PRICE
    # Returns float or None if unavailable
    ...

def submit_prices(deal_id: int, target_px: float, acq_px: float | None):
    requests.post(f"{API_BASE}/spreads/prices/{deal_id}", json={
        "target_price": target_px,
        "acquirer_price": acq_px,
        "price_date": str(date.today()),
        "source": "bloomberg"
    })

if __name__ == "__main__":
    for deal in get_active_deals():
        target_px = get_bloomberg_price(deal["target_ticker"])
        acq_px = get_bloomberg_price(deal["acquirer_ticker"]) if deal.get("acquirer_ticker") else None
        if target_px:
            submit_prices(deal["id"], target_px, acq_px)
            print(f"Updated {deal['target_ticker']}: {target_px}")
```

**Schedule:** Windows Task Scheduler or Linux cron, after market close (e.g. 18:30 CET / 17:30 GMT):
```cron
30 17 * * 1-5  /opt/ma-dashboard/.venv/bin/python /opt/ma-dashboard/scripts/price_update.py
```

### 5.4 Option C — CSV drop (fallback)

A simpler alternative: export prices from Bloomberg to CSV each evening, then run an import script:
```
deal_id, target_ticker, target_price, acquirer_price, price_date
1, EA US Equity, 67.42, 71.00, 2026-02-26
...
```

### 5.5 "Refresh" button (requires development)

Once the bulk price update script is in place, add a "Refresh" button to the Dashboard, Deals,
and Spreads pages. Clicking it calls `POST /api/v1/spreads/prices/refresh` which triggers the
price fetch script server-side and returns when complete. This is in the ROADMAP (Feature 2).

---

## 6. Fund Rates: Funding, WHT, FX

### 6.1 What is stored

The `FundRate` table holds all rate types:

| `rate_type` | `region_code` | `value` | Description |
|-------------|---------------|---------|-------------|
| `funding`   | `EUR`         | `0.0375` | Annual borrowing cost (3.75%) in EUR |
| `funding`   | `USD`         | `0.0525` | Annual borrowing cost in USD |
| `withholding_tax` | `US`   | `0.15`  | 15% WHT on US dividends |
| `withholding_tax` | `NL`   | `0.15`  | 15% WHT on Dutch dividends |
| `fx`        | `USD`         | `0.925` | USD/EUR rate |
| `fx`        | `GBP`         | `1.175` | GBP/EUR rate |

### 6.2 Managing rates via Settings UI

The **Settings page** in the app has a full rate CRUD interface:
- View all rates by type
- Add / edit / delete individual rates
- No developer involvement needed for rate updates

### 6.3 Funding rate automation

If connected to Bloomberg or a central bank API, funding rates can be updated automatically.
ECB deposit facility rate changes are infrequent — manual updates via Settings are usually sufficient.

For automation, a script can call:
```http
PUT /api/v1/spreads/fund-rates/{id}
Content-Type: application/json
{"rate_type": "funding", "region_code": "EUR", "value": 0.035}
```

---

## 7. Withholding Tax Import

### 7.1 WHT in the system

Withholding taxes are stored as `FundRate` rows with `rate_type = "withholding_tax"` and
`region_code = <ISO country code>` (e.g. `US`, `DE`, `NL`, `GB`, `SE`).

The WHT rate for a deal is looked up by matching the deal's country ISO to these rates.

### 7.2 Import from CSV file

Prepare a CSV file (you can provide the file):
```csv
country_iso,rate_pct
US,15.00
GB,0.00
DE,26.375
NL,15.00
SE,30.00
FR,28.00
CH,35.00
AU,30.00
JP,20.42
CA,25.00
```

Import script (run once, then update manually as treaties change):

```python
# scripts/import_wht.py
import csv, requests

API_BASE = "http://localhost:8001/api/v1"

with open("wht_rates.csv") as f:
    for row in csv.DictReader(f):
        country = row["country_iso"].strip().upper()
        rate = float(row["rate_pct"]) / 100

        # Try to update existing; if not found, create
        rates = requests.get(f"{API_BASE}/spreads/fund-rates",
                             params={"rate_type": "withholding_tax"}).json()
        existing = next((r for r in rates if r["region_code"] == country), None)

        if existing:
            requests.put(f"{API_BASE}/spreads/fund-rates/{existing['id']}",
                        json={"rate_type": "withholding_tax", "region_code": country, "value": rate})
            print(f"Updated WHT {country}: {rate:.2%}")
        else:
            requests.post(f"{API_BASE}/spreads/fund-rates",
                         json={"rate_type": "withholding_tax", "region_code": country, "value": rate})
            print(f"Created WHT {country}: {rate:.2%}")
```

```bash
python scripts/import_wht.py
```

### 7.3 Updates

WHT rates change when double-tax treaties are renegotiated (infrequent). Update manually via the
Settings page, or re-run the import script with an updated CSV.

---

## 8. Currency (FX) Rate Updates

### 8.1 FX rates in the system

FX rates are stored as `FundRate` rows with `rate_type = "fx"` and `region_code = <currency code>`
(e.g. `USD`, `GBP`, `SEK`). Values are the rate **to EUR** (1 USD = X EUR).

### 8.2 Manual updates via Settings

For daily FX updates, the simplest approach is the Settings page FX section.

### 8.3 Automated ECB feed (recommended)

The European Central Bank publishes daily FX rates for free. Example script:

```python
# scripts/update_fx.py
import requests
import xml.etree.ElementTree as ET

API_BASE = "http://localhost:8001/api/v1"

# ECB daily FX feed (EUR base)
ECB_URL = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml"

NS = "{http://www.ecb.int/vocabulary/2002-08-01/eurofxref}"

def fetch_ecb_rates() -> dict[str, float]:
    """Returns dict of {currency: rate_to_eur} from ECB."""
    r = requests.get(ECB_URL, timeout=10)
    root = ET.fromstring(r.content)
    rates = {}
    for cube in root.iter(f"{NS}Cube"):
        if "currency" in cube.attrib:
            # ECB gives EUR/XXX (how many XXX per 1 EUR)
            # We need XXX/EUR (how many EUR per 1 XXX) = 1/rate
            rates[cube.attrib["currency"]] = 1 / float(cube.attrib["rate"])
    return rates

def update_fx_rate(currency: str, rate_eur: float, existing_rates: list):
    existing = next((r for r in existing_rates if r["region_code"] == currency), None)
    if existing:
        requests.put(f"{API_BASE}/spreads/fund-rates/{existing['id']}",
                    json={"rate_type": "fx", "region_code": currency, "value": rate_eur})
    else:
        requests.post(f"{API_BASE}/spreads/fund-rates",
                     json={"rate_type": "fx", "region_code": currency, "value": rate_eur})

if __name__ == "__main__":
    currencies_to_track = ["USD", "GBP", "SEK", "CHF", "JPY", "AUD", "CAD", "HKD", "DKK", "NOK"]
    ecb_rates = fetch_ecb_rates()
    existing = requests.get(f"{API_BASE}/spreads/fund-rates", params={"rate_type": "fx"}).json()

    for ccy in currencies_to_track:
        if ccy in ecb_rates:
            update_fx_rate(ccy, ecb_rates[ccy], existing)
            print(f"Updated FX {ccy}: {ecb_rates[ccy]:.6f} EUR")
        else:
            print(f"Warning: {ccy} not in ECB feed")
```

**Schedule:** Daily on business days, after European close (18:00 CET):
```cron
0 18 * * 1-5  /opt/ma-dashboard/.venv/bin/python /opt/ma-dashboard/scripts/update_fx.py
```

**Adding new currencies:** Update the `currencies_to_track` list in the script. The app's Settings page
also allows adding currencies manually at any time.

---

## 9. Bloomberg Ticker → Country ISO

### 9.1 Why this matters

Withholding tax is determined by the target company's country of domicile, not the deal region.
For example, a European deal on a Swedish target needs the Swedish WHT rate (30%), not a generic EU rate.

The `Deal.region` field (NA/EU/APAC/OTHER) is too coarse for this. A `country_iso` field
(e.g. `SE`, `DE`, `NL`) is needed to look up the exact WHT row in `FundRate`.

### 9.2 Current status

**Not yet implemented.** The WHT lookup currently uses `region` as a fallback.
This is a development task — the development team needs to:

1. Add `country_iso: str | None` field to the `Deal` model
2. Auto-populate it on deal create/update by calling `BDP(ticker, "COUNTRY_ISO")` via blpapi
3. Use `country_iso` (falling back to `region`) when looking up WHT in `spread_calc.py`

### 9.3 Bloomberg API call

```python
# In backend/app/utils/bloomberg_lookup.py (to be created)
import blpapi

def get_country_iso(bloomberg_ticker: str) -> str | None:
    """Returns 2-letter ISO country code for the ticker's country of domicile."""
    # Use BDP service: bloomberg_ticker = "EA US Equity"
    # Field: "COUNTRY_ISO"
    # Returns e.g. "US", "SE", "GB", "DE"
    ...
```

### 9.4 Manual workaround (until implemented)

Until the auto-lookup is built, country ISO can be set manually per deal via the Deal edit form.
Add a "Country ISO" text field to the DealForm (2-letter code) — a small frontend-only change.

---

## 10. Dividend Auto-Import

### 10.1 Dividends in the spread model

Dividends are factored into net spread calculations. The system already stores:
- `SpreadTerms.dividend_target` — annual dividend per share of target
- `SpreadTerms.div_frequency_target` — payment frequency (annual/semi-annual/quarterly)
- `SpreadTerms.next_div_date_target` — date of next dividend payment
- Same fields for acquirer (`dividend_acquirer`, `div_frequency_acq`, `next_div_date_acq`)

Only dividends payable **before the expected closing date** are included in the carry calculation.

### 10.2 Manual entry (current)

Dividends are entered manually via the Spread Terms form in DealDetailPage. This is the current
supported workflow. The fields are clearly labelled and the impact is immediately visible in the spread.

### 10.3 Bloomberg auto-import (planned feature)

A script can populate dividend fields automatically for all active deals:

```python
# scripts/import_dividends.py (skeleton)
import blpapi, requests
from datetime import date

API_BASE = "http://localhost:8001/api/v1"

def get_bloomberg_dividends(ticker: str, end_date: str):
    """
    Returns upcoming dividend data for ticker up to end_date.
    Bloomberg fields: DVD_HIST_ALL or BDVD_PR_CONT_GROSS
    Relevant fields: EX_DATE, DIV_AMT, DIV_FREQ
    """
    ...

deals = requests.get(f"{API_BASE}/deals", params={"status": "active"}).json()
for deal in deals:
    if not deal.get("expected_close_date"):
        continue
    close_date = deal["expected_close_date"]

    # Target dividends
    div = get_bloomberg_dividends(deal["target_ticker"], close_date)
    if div:
        requests.put(f"{API_BASE}/spreads/terms/{deal['id']}", json={
            "dividend_target": div["amount"],
            "div_frequency_target": div["frequency"],
            "next_div_date_target": div["next_ex_date"],
        })
```

**Important**: All dividend fields remain manually editable via the SpreadTermsForm. Auto-imported
values can be reviewed and overridden by the analyst at any time.

### 10.4 Implementation note for development team

The dividend auto-import is a future script, not a core backend feature. It calls existing API
endpoints — no new backend routes are needed. The development team just needs to:
1. Confirm the Bloomberg fields available in your blpapi subscription
2. Test that `PUT /spreads/terms/{deal_id}` partial updates work correctly for dividend fields

---

## 11. Backup & Maintenance

### 11.1 Database backup

**Daily automated backup** (Linux):
```bash
# /etc/cron.d/ma-dashboard-backup
0 2 * * *  root  mysqldump -u ma_dashboard -p<password> ma_dashboard \
  | gzip > /var/backups/ma_dashboard_$(date +\%Y\%m\%d).sql.gz
```

Keep 30 days of backups; archive monthly backups for 1 year.

**Windows Task Scheduler equivalent:**
```powershell
# Run daily at 02:00
mysqldump.exe -u ma_dashboard -p<password> ma_dashboard | gzip > C:\Backups\ma_dashboard_%date%.sql.gz
```

### 11.2 Uploaded files backup

Research uploads and analysis files are stored on disk (path configured in `app/core/config.py`).
Include this directory in your regular file backup.

### 11.3 Log rotation

The backend logs to stdout (captured by systemd/NSSM). Configure log rotation:
```
# /etc/logrotate.d/ma-dashboard
/var/log/ma-dashboard/*.log {
    daily
    rotate 30
    compress
    missingok
}
```

### 11.4 App updates

When a new version is released:
1. Pull the latest code (`git pull`)
2. Rebuild the frontend: `cd frontend && npm install && npm run build`
3. Restart the backend service: `systemctl restart ma-dashboard`
4. The backend runs `SQLModel.metadata.create_all()` on startup — new tables/columns are added
   automatically. **Note:** Column removals or renames require manual migration.

### 11.5 Database growth

The `DealPrice` table grows by ~1 row per active deal per trading day.
With 20 active deals over 2 years: 20 × 500 = 10,000 rows. This is negligible.
The rest of the tables (Deal, ResearchItem, etc.) are small and grow slowly.

No archiving or partitioning is needed for typical hedge fund portfolios.

---

## Quick Reference — Key API Endpoints for Scripts

All scripts should hit the API (not the database directly) to stay compatible with future versions.

| Operation | Endpoint |
|-----------|----------|
| List active deals | `GET /api/v1/deals?status=active` |
| Submit price for a deal | `POST /api/v1/spreads/prices/{deal_id}` |
| Update a fund rate | `PUT /api/v1/spreads/fund-rates/{id}` |
| Create a fund rate | `POST /api/v1/spreads/fund-rates` |
| List fund rates | `GET /api/v1/spreads/fund-rates?rate_type=fx` |
| Update spread terms | `PUT /api/v1/spreads/terms/{deal_id}` |

**Base URL:** `http://<server-hostname>/api/v1` (via reverse proxy on port 80)
or `http://localhost:8001/api/v1` (direct to backend, for scripts running on the server)

---

*For questions or issues, contact the development team.*
