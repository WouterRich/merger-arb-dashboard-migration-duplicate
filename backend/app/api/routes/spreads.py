"""Spreads API — spread terms, prices, fund settings, and computed overview."""

from datetime import date, timedelta

from fastapi import APIRouter, Depends
from sqlmodel import Session, col, select

from app.api.schemas.spread import (
    DealPriceCreate,
    DealPriceResponse,
    DealWithoutTermsResponse,
    FundConfig,
    FundRateCreate,
    FundRateResponse,
    FundSettingsResponse,
    FundSettingsUpdate,
    MoverRowResponse,
    SparklinePointResponse,
    SpreadRowResponse,
    SpreadTermsCreate,
    SpreadTermsResponse,
    SpreadsDebugResponse,
    SpreadsDebugRow,
    SpreadsOverviewResponse,
    SpreadsTotalsResponse,
)
from app.core.database import get_session
from app.core.exceptions import NotFoundError, ValidationError
from app.core.logging import logger
from app.models.deal import Deal
from app.models.deal_price import DealPrice
from app.models.fund_rate import FundRate
from app.models.fund_settings import FundSettings
from app.models.spread_terms import SpreadTerms
from app.utils.spread_calc import compute_spreads

router = APIRouter(prefix="/spreads", tags=["spreads"])


# ── Helper functions ─────────────────────────────────────────────


def _get_latest_prices(session: Session, deal_id: int) -> DealPrice | None:
    """Get the most recent price entry for a deal."""
    statement = (
        select(DealPrice)
        .where(DealPrice.deal_id == deal_id)
        .order_by(col(DealPrice.price_date).desc())
        .limit(1)
    )
    return session.exec(statement).first()


def _get_fund_settings(session: Session) -> FundConfig:
    """Get fund settings as a FundConfig, with defaults if unset."""
    row = session.get(FundSettings, 1)
    if row:
        return FundConfig(fund_size=row.fund_size, risk_per_deal=row.risk_per_deal, base_currency=row.base_currency)
    return FundConfig()


def _get_rates_map(session: Session) -> dict[tuple[str, str], float]:
    """Load all fund rates into a lookup dict keyed by (type, code)."""
    rows = session.exec(select(FundRate)).all()
    return {(r.rate_type, r.region_code.upper()): r.value for r in rows}


def _upsert_prices(
    session: Session,
    deal_id: int,
    target_px: float | None,
    acquirer_px: float | None,
    source: str,
    price_date: date | None = None,
) -> DealPrice:
    """Insert or update a price entry for a deal on a given date."""
    pd = price_date or date.today()
    existing = session.exec(
        select(DealPrice)
        .where(DealPrice.deal_id == deal_id, DealPrice.price_date == pd)
    ).first()

    if existing:
        existing.target_price = target_px
        existing.acquirer_price = acquirer_px
        existing.source = source
        session.add(existing)
        return existing

    new_price = DealPrice(
        deal_id=deal_id,
        price_date=pd,
        target_price=target_px,
        acquirer_price=acquirer_px,
        source=source,
    )
    session.add(new_price)
    return new_price


# ── Debug endpoint ───────────────────────────────────────────────


@router.get("/debug", response_model=SpreadsDebugResponse)
def spreads_debug(
    session: Session = Depends(get_session),
) -> SpreadsDebugResponse:
    """Return raw deal data for debugging missing fields."""
    statement = (
        select(Deal, SpreadTerms)
        .join(SpreadTerms, SpreadTerms.deal_id == Deal.id)
        .where(Deal.status == "active")
    )
    rows = session.exec(statement).all()
    result = []
    for deal, terms in rows:
        result.append(SpreadsDebugRow(
            deal_id=deal.id,
            target_ticker=deal.target_ticker,
            status=deal.status,
            region=deal.region,
            deal_currency=deal.deal_currency,
            spread_on_break=deal.spread_on_break,
            announcement_date=str(deal.announcement_date) if deal.announcement_date else None,
            expected_close_date=str(deal.expected_close_date) if deal.expected_close_date else None,
            deal_type=deal.deal_type,
            terms_id=terms.id,
            cash_terms=terms.cash_terms,
            stock_terms=terms.stock_terms,
            override_target=terms.price_override_target,
            override_acquirer=terms.price_override_acquirer,
        ))
    return SpreadsDebugResponse(deals=result, count=len(result))


# ── Spreads overview (computed) ──────────────────────────────────


@router.get("/overview", response_model=SpreadsOverviewResponse)
def spreads_overview(
    session: Session = Depends(get_session),
) -> SpreadsOverviewResponse:
    """Compute and return the full spreads table for all active deals."""
    fund_settings = _get_fund_settings(session)
    rates_map = _get_rates_map(session)

    # Active deals with spread terms
    statement = (
        select(Deal, SpreadTerms)
        .join(SpreadTerms, SpreadTerms.deal_id == Deal.id)
        .where(Deal.status == "active")
        .order_by(col(Deal.target_ticker))
    )
    rows = session.exec(statement).all()

    # Active deals without spread terms (for the "add" prompt)
    all_active = session.exec(
        select(Deal).where(Deal.status == "active").order_by(col(Deal.target_ticker))
    ).all()
    has_terms = {terms.deal_id for _, terms in rows}
    deals_without_terms = [
        DealWithoutTermsResponse(id=d.id, target_ticker=d.target_ticker, target_company=d.target_company)
        for d in all_active
        if d.id not in has_terms
    ]

    spreads: list[SpreadRowResponse] = []
    totals_gain = 0.0
    totals_risk = 0.0
    totals_count = 0
    weighted_ann_net = 0.0
    weight_sum = 0.0

    # Accumulators for simple averages (across deals with computed spreads)
    sum_gross_pct = 0.0
    sum_ann_gross = 0.0
    sum_net_pct = 0.0
    sum_ann_net_simple = 0.0
    sum_impl_prob = 0.0
    sum_days = 0.0
    n_gross_pct = 0
    n_ann_gross = 0
    n_net_pct = 0
    n_ann_net_simple = 0
    n_impl_prob = 0
    n_days = 0

    for deal, terms in rows:
        prices = _get_latest_prices(session, deal.id)

        # Log deal fields for debugging
        logger.info(
            "Spread row deal=%d ticker=%s status=%r region=%r ccy=%r break=%r ann=%r exp=%r",
            deal.id, deal.target_ticker, deal.status, deal.region,
            deal.deal_currency, deal.spread_on_break,
            deal.announcement_date, deal.expected_close_date,
        )

        # Determine effective prices (market or override)
        target_px = prices.target_price if prices else None
        acquirer_px = prices.acquirer_price if prices else None
        px_date = prices.price_date if prices else None
        using_override_target = False
        using_override_acquirer = False

        if terms.price_override_target is not None:
            target_px = terms.price_override_target
            using_override_target = True
        if terms.price_override_acquirer is not None:
            acquirer_px = terms.price_override_acquirer
            using_override_acquirer = True

        calc = compute_spreads(deal, terms, target_px, acquirer_px, fund_settings, rates_map)

        row_data = SpreadRowResponse(
            deal_id=deal.id,
            target_ticker=deal.target_ticker,
            deal_type=deal.deal_type,
            acquirer_ticker=terms.acquirer_ticker or deal.acquirer_ticker,
            status=deal.status,
            region=deal.region,
            deal_currency=deal.deal_currency,
            announcement_date=deal.announcement_date,
            expected_close_date=deal.expected_close_date,
            spread_on_break=deal.spread_on_break,
            target_px=target_px,
            acquirer_px=acquirer_px,
            px_date=px_date,
            using_override_target=using_override_target,
            using_override_acquirer=using_override_acquirer,
            scaling=terms.scaling or 100,
            risk_flag=deal.risk_flag,
        )

        if calc:
            row_data.deal_value = calc.deal_value
            row_data.gross_spread = calc.gross_spread
            row_data.gross_pct = calc.gross_pct
            row_data.ann_gross = calc.ann_gross
            row_data.net_spread = calc.net_spread
            row_data.net_pct = calc.net_pct
            row_data.ann_net = calc.ann_net
            row_data.downside = calc.downside
            row_data.down_pct = calc.down_pct
            row_data.impl_prob = calc.impl_prob
            row_data.days = calc.days
            row_data.fx_rate = calc.fx_rate
            row_data.risk_eur = calc.risk_eur
            row_data.max_shares = calc.max_shares
            row_data.scaled_shares = calc.scaled_shares
            row_data.gain_eur = calc.gain_eur
            row_data.carry_funding_cost = calc.carry.funding_cost
            row_data.carry_borrow_cost = calc.carry.borrow_cost
            row_data.carry_div_target_net = calc.carry.div_target_net
            row_data.carry_div_acq_net = calc.carry.div_acq_net

            totals_gain += calc.gain_eur
            totals_risk += calc.risk_eur
            totals_count += 1
            if calc.ann_net is not None and calc.gain_eur:
                weighted_ann_net += calc.ann_net * abs(calc.gain_eur)
                weight_sum += abs(calc.gain_eur)

            # Simple averages
            if calc.gross_pct is not None:
                sum_gross_pct += calc.gross_pct
                n_gross_pct += 1
            if calc.ann_gross is not None:
                sum_ann_gross += calc.ann_gross
                n_ann_gross += 1
            if calc.net_pct is not None:
                sum_net_pct += calc.net_pct
                n_net_pct += 1
            if calc.ann_net is not None:
                sum_ann_net_simple += calc.ann_net
                n_ann_net_simple += 1
            if calc.impl_prob is not None:
                sum_impl_prob += calc.impl_prob
                n_impl_prob += 1
            if calc.days is not None:
                sum_days += calc.days
                n_days += 1

        spreads.append(row_data)

    avg_ann_net = round(weighted_ann_net / weight_sum, 2) if weight_sum > 0 else None

    logger.info("Spreads overview: %d deals computed, total gain=%.2f EUR", totals_count, totals_gain)
    logger.info(
        "Totals: avg_gross=%.2f(%d) avg_ann_gross=%.2f(%d) avg_net=%.2f(%d) avg_impl=%.1f(%d) avg_days=%.0f(%d)",
        sum_gross_pct, n_gross_pct, sum_ann_gross, n_ann_gross,
        sum_net_pct, n_net_pct, sum_impl_prob, n_impl_prob,
        sum_days, n_days,
    )

    return SpreadsOverviewResponse(
        spreads=spreads,
        totals=SpreadsTotalsResponse(
            gain_eur=round(totals_gain, 2),
            risk_eur=round(totals_risk, 2),
            count=totals_count,
            avg_gross_pct=round(sum_gross_pct / n_gross_pct, 2) if n_gross_pct else None,
            avg_ann_gross=round(sum_ann_gross / n_ann_gross, 2) if n_ann_gross else None,
            avg_net_pct=round(sum_net_pct / n_net_pct, 2) if n_net_pct else None,
            avg_ann_net=avg_ann_net,
            avg_impl_prob=round(sum_impl_prob / n_impl_prob, 1) if n_impl_prob else None,
            avg_days=round(sum_days / n_days, 0) if n_days else None,
        ),
        deals_without_terms=deals_without_terms,
    )


# ── Sparkline (ann_gross history per deal) ───────────────────────


@router.get("/sparkline/{deal_id}", response_model=list[SparklinePointResponse])
def get_sparkline(
    deal_id: int,
    limit: int = 60,
    session: Session = Depends(get_session),
) -> list[SparklinePointResponse]:
    """Return ann_gross computed for each historical price point for a deal."""
    deal = session.get(Deal, deal_id)
    if not deal:
        raise NotFoundError("Deal", deal_id)
    terms = session.exec(
        select(SpreadTerms).where(SpreadTerms.deal_id == deal_id)
    ).first()
    if not terms:
        return []

    fund_settings = _get_fund_settings(session)
    rates_map = _get_rates_map(session)

    prices = session.exec(
        select(DealPrice)
        .where(DealPrice.deal_id == deal_id)
        .order_by(col(DealPrice.price_date).asc())
        .limit(limit)
    ).all()

    result = []
    for price in prices:
        target_px = terms.price_override_target if terms.price_override_target is not None else price.target_price
        acquirer_px = terms.price_override_acquirer if terms.price_override_acquirer is not None else price.acquirer_price
        calc = compute_spreads(deal, terms, target_px, acquirer_px, fund_settings, rates_map)
        result.append(SparklinePointResponse(
            price_date=price.price_date,
            ann_gross=round(calc.ann_gross, 2) if calc and calc.ann_gross is not None else None,
        ))

    return result


# ── Top movers (ann_gross delta over 1d/1w/1m) ───────────────────


@router.get("/movers", response_model=list[MoverRowResponse])
def get_movers(
    session: Session = Depends(get_session),
) -> list[MoverRowResponse]:
    """Return ann_gross deltas (1d/1w/1m) for all active deals with price history."""
    fund_settings = _get_fund_settings(session)
    rates_map = _get_rates_map(session)
    today = date.today()

    statement = (
        select(Deal, SpreadTerms)
        .join(SpreadTerms, SpreadTerms.deal_id == Deal.id)
        .where(Deal.status == "active")
        .order_by(col(Deal.target_ticker))
    )
    rows = session.exec(statement).all()

    result: list[MoverRowResponse] = []
    for deal, terms in rows:
        current_price = _get_latest_prices(session, deal.id)
        if not current_price:
            continue

        target_px = terms.price_override_target if terms.price_override_target is not None else current_price.target_price
        acquirer_px = terms.price_override_acquirer if terms.price_override_acquirer is not None else current_price.acquirer_price
        current_calc = compute_spreads(deal, terms, target_px, acquirer_px, fund_settings, rates_map)
        if not current_calc or current_calc.ann_gross is None:
            continue

        def hist_ann_gross(days_ago: int) -> float | None:
            cutoff = today - timedelta(days=days_ago)
            hist = session.exec(
                select(DealPrice)
                .where(DealPrice.deal_id == deal.id, DealPrice.price_date <= cutoff)
                .order_by(col(DealPrice.price_date).desc())
                .limit(1)
            ).first()
            if not hist:
                return None
            h_target = terms.price_override_target if terms.price_override_target is not None else hist.target_price
            h_acquirer = terms.price_override_acquirer if terms.price_override_acquirer is not None else hist.acquirer_price
            h_calc = compute_spreads(deal, terms, h_target, h_acquirer, fund_settings, rates_map)
            return h_calc.ann_gross if h_calc else None

        ag_1d = hist_ann_gross(1)
        ag_1w = hist_ann_gross(7)
        ag_1m = hist_ann_gross(30)
        cur = current_calc.ann_gross

        result.append(MoverRowResponse(
            deal_id=deal.id,
            target_ticker=deal.target_ticker,
            status=deal.status,
            current_ann_gross=round(cur, 2),
            delta_1d=round(cur - ag_1d, 2) if ag_1d is not None else None,
            delta_1w=round(cur - ag_1w, 2) if ag_1w is not None else None,
            delta_1m=round(cur - ag_1m, 2) if ag_1m is not None else None,
            px_date=current_price.price_date,
        ))

    result.sort(key=lambda r: abs(r.delta_1d) if r.delta_1d is not None else 0, reverse=True)
    return result


# ── Spread terms CRUD ────────────────────────────────────────────


@router.get("/terms/{deal_id}", response_model=SpreadTermsResponse)
def get_spread_terms(
    deal_id: int,
    session: Session = Depends(get_session),
) -> SpreadTermsResponse:
    """Get spread terms for a deal."""
    terms = session.exec(
        select(SpreadTerms).where(SpreadTerms.deal_id == deal_id)
    ).first()
    if not terms:
        raise NotFoundError("SpreadTerms", deal_id)
    return SpreadTermsResponse.model_validate(terms)


@router.put("/terms/{deal_id}", response_model=SpreadTermsResponse)
def upsert_spread_terms(
    deal_id: int,
    payload: SpreadTermsCreate,
    session: Session = Depends(get_session),
) -> SpreadTermsResponse:
    """Create or update spread terms for a deal."""
    deal = session.get(Deal, deal_id)
    if not deal:
        raise NotFoundError("Deal", deal_id)

    terms = session.exec(
        select(SpreadTerms).where(SpreadTerms.deal_id == deal_id)
    ).first()

    if terms:
        for field, value in payload.model_dump().items():
            setattr(terms, field, value)
    else:
        terms = SpreadTerms(deal_id=deal_id, **payload.model_dump())

    session.add(terms)
    session.commit()
    session.refresh(terms)

    logger.info("Upserted spread terms for deal %d", deal_id)
    return SpreadTermsResponse.model_validate(terms)


@router.delete("/terms/{deal_id}", status_code=204)
def delete_spread_terms(
    deal_id: int,
    session: Session = Depends(get_session),
) -> None:
    """Remove spread terms for a deal."""
    terms = session.exec(
        select(SpreadTerms).where(SpreadTerms.deal_id == deal_id)
    ).first()
    if not terms:
        raise NotFoundError("SpreadTerms", deal_id)

    session.delete(terms)
    session.commit()
    logger.info("Deleted spread terms for deal %d", deal_id)


@router.patch("/terms/{deal_id}/quick", response_model=SpreadTermsResponse)
def quick_update_terms(
    deal_id: int,
    field: str,
    value: str | None = None,
    session: Session = Depends(get_session),
) -> SpreadTermsResponse:
    """Inline update for a single field (expected_close, break, scaling, price overrides)."""
    deal = session.get(Deal, deal_id)
    if not deal:
        raise NotFoundError("Deal", deal_id)

    terms = session.exec(
        select(SpreadTerms).where(SpreadTerms.deal_id == deal_id)
    ).first()
    if not terms:
        raise NotFoundError("SpreadTerms", deal_id)

    parsed_float = _safe_float(value)

    if field == "expected_close_date" and value:
        from datetime import datetime as _dt
        try:
            deal.expected_close_date = _dt.strptime(value[:10], "%Y-%m-%d").date()
        except (ValueError, TypeError):
            raise ValidationError(f"Invalid date format: {value}")
        session.add(deal)
    elif field == "spread_on_break" and parsed_float is not None:
        deal.spread_on_break = parsed_float
        session.add(deal)
    elif field == "scaling" and parsed_float is not None:
        terms.scaling = parsed_float
    elif field == "price_override_target":
        terms.price_override_target = parsed_float
    elif field == "price_override_acquirer":
        terms.price_override_acquirer = parsed_float
    elif field == "reset_target":
        terms.price_override_target = None
    elif field == "reset_acquirer":
        terms.price_override_acquirer = None
    else:
        raise ValidationError(f"Unknown or invalid quick-update field: {field}")

    session.add(terms)
    session.commit()
    session.refresh(terms)

    logger.info("Quick-updated deal %d: %s=%s", deal_id, field, value)
    return SpreadTermsResponse.model_validate(terms)


# ── Prices ───────────────────────────────────────────────────────


@router.post("/prices/{deal_id}", response_model=DealPriceResponse, status_code=201)
def submit_prices(
    deal_id: int,
    payload: DealPriceCreate,
    session: Session = Depends(get_session),
) -> DealPriceResponse:
    """Submit (upsert) prices for a deal on a given date."""
    deal = session.get(Deal, deal_id)
    if not deal:
        raise NotFoundError("Deal", deal_id)

    price = _upsert_prices(
        session,
        deal_id,
        payload.target_price,
        payload.acquirer_price,
        payload.source,
        payload.price_date,
    )
    session.commit()
    session.refresh(price)

    logger.info(
        "Price submitted for deal %d: target=%.4f, acquirer=%s, date=%s",
        deal_id,
        payload.target_price or 0,
        payload.acquirer_price,
        price.price_date,
    )
    return DealPriceResponse.model_validate(price)


@router.get("/prices/{deal_id}", response_model=list[DealPriceResponse])
def get_price_history(
    deal_id: int,
    limit: int = 30,
    session: Session = Depends(get_session),
) -> list[DealPriceResponse]:
    """Get recent price history for a deal."""
    prices = session.exec(
        select(DealPrice)
        .where(DealPrice.deal_id == deal_id)
        .order_by(col(DealPrice.price_date).desc())
        .limit(limit)
    ).all()
    return [DealPriceResponse.model_validate(p) for p in prices]


# ── Fund settings ────────────────────────────────────────────────


@router.get("/fund-settings", response_model=FundSettingsResponse)
def get_fund_settings(
    session: Session = Depends(get_session),
) -> FundSettingsResponse:
    """Get fund settings (creates defaults if not set)."""
    settings = session.get(FundSettings, 1)
    if not settings:
        settings = FundSettings(id=1)
        session.add(settings)
        session.commit()
        session.refresh(settings)
    return FundSettingsResponse.model_validate(settings)


@router.put("/fund-settings", response_model=FundSettingsResponse)
def update_fund_settings(
    payload: FundSettingsUpdate,
    session: Session = Depends(get_session),
) -> FundSettingsResponse:
    """Update fund settings (upsert)."""
    settings = session.get(FundSettings, 1)
    if settings:
        settings.fund_size = payload.fund_size
        settings.risk_per_deal = payload.risk_per_deal
        settings.base_currency = payload.base_currency
    else:
        settings = FundSettings(
            id=1,
            fund_size=payload.fund_size,
            risk_per_deal=payload.risk_per_deal,
            base_currency=payload.base_currency,
        )
    session.add(settings)
    session.commit()
    session.refresh(settings)

    logger.info("Fund settings updated: size=%.0f, risk=%.0f, currency=%s",
                settings.fund_size, settings.risk_per_deal, settings.base_currency)
    return FundSettingsResponse.model_validate(settings)


# ── Fund rates ───────────────────────────────────────────────────


@router.get("/fund-rates", response_model=list[FundRateResponse])
def list_fund_rates(
    rate_type: str | None = None,
    session: Session = Depends(get_session),
) -> list[FundRateResponse]:
    """List fund rates, optionally filtered by type."""
    query = select(FundRate).order_by(FundRate.rate_type, FundRate.region_code)
    if rate_type:
        query = query.where(FundRate.rate_type == rate_type)
    rates = session.exec(query).all()
    return [FundRateResponse.model_validate(r) for r in rates]


@router.post("/fund-rates", response_model=FundRateResponse, status_code=201)
def create_fund_rate(
    payload: FundRateCreate,
    session: Session = Depends(get_session),
) -> FundRateResponse:
    """Create a new fund rate entry."""
    rate = FundRate(**payload.model_dump())
    rate.region_code = rate.region_code.upper()
    session.add(rate)
    session.commit()
    session.refresh(rate)

    logger.info("Created fund rate: %s/%s = %.6f", rate.rate_type, rate.region_code, rate.value)
    return FundRateResponse.model_validate(rate)


@router.put("/fund-rates/{rate_id}", response_model=FundRateResponse)
def update_fund_rate(
    rate_id: int,
    payload: FundRateCreate,
    session: Session = Depends(get_session),
) -> FundRateResponse:
    """Update an existing fund rate."""
    rate = session.get(FundRate, rate_id)
    if not rate:
        raise NotFoundError("FundRate", rate_id)

    rate.rate_type = payload.rate_type
    rate.region_code = payload.region_code.upper()
    rate.label = payload.label
    rate.value = payload.value
    session.add(rate)
    session.commit()
    session.refresh(rate)

    logger.info("Updated fund rate %d: %s/%s = %.6f", rate_id, rate.rate_type, rate.region_code, rate.value)
    return FundRateResponse.model_validate(rate)


@router.delete("/fund-rates/{rate_id}", status_code=204)
def delete_fund_rate(
    rate_id: int,
    session: Session = Depends(get_session),
) -> None:
    """Delete a fund rate."""
    rate = session.get(FundRate, rate_id)
    if not rate:
        raise NotFoundError("FundRate", rate_id)
    session.delete(rate)
    session.commit()
    logger.info("Deleted fund rate %d", rate_id)


# ── Private helpers ──────────────────────────────────────────────


def _safe_float(val: str | None) -> float | None:
    """Parse a string to float, returning None on failure."""
    if val is None or val.strip() == "":
        return None
    try:
        return float(val)
    except (ValueError, TypeError):
        return None
