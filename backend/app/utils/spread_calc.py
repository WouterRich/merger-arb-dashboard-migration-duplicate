"""Spread calculation engine.

Computes gross/net spreads, annualized returns, implied probability,
and position sizing from deal terms, prices, and fund settings.

All financial logic is preserved from v1.3 — only the types changed.
"""

from datetime import date, datetime, timedelta

from app.api.schemas.spread import CarryComponents, FundConfig, SpreadResult
from app.core.logging import logger
from app.models.deal import Deal
from app.models.spread_terms import SpreadTerms


def parse_date(val: str | date | None) -> date | None:
    """Parse a date string (YYYY-MM-DD) to a date object."""
    if val is None:
        return None
    if isinstance(val, date):
        return val
    try:
        return datetime.strptime(str(val)[:10], "%Y-%m-%d").date()
    except (ValueError, TypeError):
        return None


def _count_div_payments(
    next_div_date: date | None,
    frequency: int | None,
    close_date: date | None,
) -> int:
    """Count dividend payments between today and expected close date."""
    if not next_div_date or not frequency or frequency <= 0 or not close_date:
        return 0

    today = date.today()
    interval_days = 365 // frequency

    # Advance past dates forward
    d = next_div_date
    while d < today:
        d += timedelta(days=interval_days)

    # Count payments until close
    count = 0
    while d <= close_date:
        count += 1
        d += timedelta(days=interval_days)
    return count


def compute_deal_value(
    terms: SpreadTerms,
    acquirer_px: float | None = None,
) -> float:
    """Compute deal value per share from terms and current acquirer price.

    Handles cash, stock, combo, collar, and CVR components.
    """
    cash = terms.cash_terms or 0.0
    ratio = terms.stock_terms or 0.0
    cvr = terms.cvr_value or 0.0

    # Collar adjustment
    if terms.collar_lower and terms.collar_upper and acquirer_px:
        if acquirer_px <= terms.collar_lower:
            ratio = terms.collar_lower_ratio or ratio
        elif acquirer_px >= terms.collar_upper:
            ratio = terms.collar_upper_ratio or ratio

    stock_value = ratio * (acquirer_px or 0.0) if ratio else 0.0
    return cash + stock_value + cvr


def compute_spreads(
    deal: Deal,
    terms: SpreadTerms,
    target_px: float | None,
    acquirer_px: float | None,
    fund_settings: FundConfig,
    rates_map: dict[tuple[str, str], float],
) -> SpreadResult | None:
    """Compute all spread metrics for a deal.

    Returns a SpreadResult dataclass with all computed fields,
    or None if insufficient price data.

    Args:
        deal: The deal record.
        terms: Spread terms for this deal.
        target_px: Current target share price.
        acquirer_px: Current acquirer share price (None for cash deals).
        fund_settings: Fund-level configuration (size, risk budget, currency).
        rates_map: Dict mapping (rate_type, region_code) to rate values.
    """
    if not target_px or target_px <= 0:
        logger.debug("No valid target price for deal %d, skipping spread calc", deal.id)
        return None

    today = date.today()
    close_date = parse_date(deal.expected_close_date)
    break_price = deal.spread_on_break
    deal_type = deal.deal_type or "cash"

    # Days to close
    days: int | None = (close_date - today).days if close_date else None
    if days is not None and days < 1:
        days = 1  # Avoid division by zero

    # Deal value
    deal_value = compute_deal_value(terms, acquirer_px)

    # Gross spread
    gross_spread = deal_value - target_px
    gross_pct = gross_spread / target_px

    # Annualized gross
    ann_gross = gross_pct * (365 / days) if days else None

    # Exchange & domicile codes for rate lookups
    exch = (terms.exchange_code or "").upper()
    iso_target = (terms.iso_domicile or exch).upper()

    # Derive acquirer exchange from ticker suffix
    acq_ticker = terms.acquirer_ticker or ""
    parts = acq_ticker.split()
    acq_exch = parts[-2].upper() if len(parts) >= 2 else exch

    # FX rate (local currency → base EUR)
    fx_rate = rates_map.get(("fx", exch)) or rates_map.get(("fx", iso_target)) or 1.0

    # Funding rate
    funding_rate = (
        rates_map.get(("funding", exch))
        or rates_map.get(("funding", iso_target))
        or 0.0
    )

    # Borrow cost (stored as percentage, e.g. 0.50 = 0.50%)
    borrow_rate = (terms.borrow_cost_ann or 0.0) / 100

    # ── Funding & borrow depend on deal type ──────────────────────
    #
    # Cash deal:  long target only → fund full exposure, no borrow
    # Stock deal: long target + short acquirer → fully hedged, no funding;
    #             borrow on short leg only
    # Combo deal: long/short part same as stock (borrow on short);
    #             remaining unhedged long exposure (target_px − stock value)
    #             funded at currency funding rate from fund settings
    #
    stock_value_per_share = (terms.stock_terms or 0.0) * (acquirer_px or 0.0)

    if deal_type == "cash":
        # Fund the entire long position
        funding_cost = target_px * funding_rate * (days / 365) if days else 0.0
        borrow_cost = 0.0
    elif deal_type == "stock":
        # Long/short fully hedged — no funding; pay borrow on short leg
        funding_cost = 0.0
        borrow_cost = stock_value_per_share * borrow_rate * (days / 365) if days else 0.0
    else:
        # Combo: borrow on the short (stock) leg, same as stock deal;
        # fund the remaining unhedged long exposure at currency funding rate
        remaining_long = max(target_px - stock_value_per_share, 0.0)
        funding_cost = remaining_long * funding_rate * (days / 365) if days else 0.0
        borrow_cost = stock_value_per_share * borrow_rate * (days / 365) if days else 0.0

    # Target dividends (net of WHT)
    wht_target = rates_map.get(("withholding_tax", iso_target)) or 0.0
    div_per_target = (
        (terms.dividend_target / (terms.div_frequency_target or 1))
        if terms.dividend_target
        else 0.0
    )
    n_div_target = (
        _count_div_payments(
            parse_date(terms.next_div_date_target),
            terms.div_frequency_target,
            close_date,
        )
        if close_date
        else 0
    )
    div_target_net = div_per_target * n_div_target * (1 - wht_target)

    # Acquirer dividends (only for stock/combo, received via exchange ratio)
    div_acq_net = 0.0
    if deal_type in ("stock", "combo") and terms.stock_terms:
        wht_acq = rates_map.get(("withholding_tax", acq_exch)) or 0.0
        div_per_acq = (
            (terms.dividend_acquirer / (terms.div_frequency_acq or 1))
            if terms.dividend_acquirer
            else 0.0
        )
        n_div_acq = (
            _count_div_payments(
                parse_date(terms.next_div_date_acq),
                terms.div_frequency_acq,
                close_date,
            )
            if close_date
            else 0
        )
        div_acq_net = div_per_acq * n_div_acq * (1 - wht_acq) * terms.stock_terms

    # Net spread
    net_spread = gross_spread - funding_cost - borrow_cost + div_target_net + div_acq_net
    net_pct = net_spread / target_px
    ann_net = net_pct * (365 / days) if days else None

    # ── Downside ───────────────────────────────────────────────────
    #
    # Cash deal:  break = price level target trades at if deal breaks
    #             downside = break_price - target_px (negative = loss)
    #
    # Stock/combo deal: break = gross spread level at which target/acquirer
    #                   ratio will trade if the deal breaks
    #                   downside = gross_spread - break_spread (negative = loss)
    #
    downside: float | None = None
    if break_price is not None:
        if deal_type == "cash":
            downside = break_price - target_px
        else:
            # break_price stores the break spread level; gross_spread is current
            downside = gross_spread - break_price
    down_pct = downside / target_px if downside is not None and target_px else None

    # Implied probability: P = 1 - net_spread / (net_spread + |downside|)
    impl_prob: float | None = None
    if downside is not None and net_spread is not None:
        denom = net_spread + abs(downside)
        if denom != 0:
            impl_prob = 1 - (net_spread / denom)

    # Position sizing
    # risk_per_deal is in EUR; downside is in local currency → convert via fx_rate
    risk_per_deal = fund_settings.risk_per_deal or 0.0
    max_shares = 0
    if downside and abs(downside) > 0 and fx_rate > 0:
        downside_eur = abs(downside) * fx_rate  # per-share loss in EUR
        max_shares = int(risk_per_deal / downside_eur) if downside_eur > 0 else 0

    scaling_factor = (terms.scaling or 100) / 100
    scaled_shares = int(max_shares * scaling_factor)

    # Gain in base currency
    gain_eur = net_spread * scaled_shares * fx_rate if net_spread else 0.0

    logger.debug(
        "Spread calc deal=%d: gross=%.4f net=%.4f ann_net=%s days=%s",
        deal.id,
        gross_spread,
        net_spread,
        f"{ann_net:.2f}" if ann_net is not None else "N/A",
        days,
    )

    return SpreadResult(
        deal_value=round(deal_value, 4),
        gross_spread=round(gross_spread, 4),
        gross_pct=round(gross_pct * 100, 2),
        ann_gross=round(ann_gross * 100, 2) if ann_gross is not None else None,
        net_spread=round(net_spread, 4),
        net_pct=round(net_pct * 100, 2),
        ann_net=round(ann_net * 100, 2) if ann_net is not None else None,
        downside=round(downside, 4) if downside is not None else None,
        down_pct=round(down_pct * 100, 2) if down_pct is not None else None,
        impl_prob=round(impl_prob * 100, 1) if impl_prob is not None else None,
        days=days,
        fx_rate=fx_rate,
        risk_eur=risk_per_deal,
        max_shares=max_shares,
        scaled_shares=scaled_shares,
        gain_eur=round(gain_eur, 2),
        carry=CarryComponents(
            funding_cost=funding_cost,
            borrow_cost=borrow_cost,
            div_target_net=div_target_net,
            div_acq_net=div_acq_net,
        ),
    )
