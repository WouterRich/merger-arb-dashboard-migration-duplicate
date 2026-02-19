"""Research items API — CRUD for documents, filings, and articles attached to deals.

Includes SEC EDGAR integration for automatic filing fetching.
"""

from datetime import date, datetime

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlmodel import Session, col, select

from app.api.schemas.common import (
    ResearchItemCreate,
    ResearchItemResponse,
    ResearchItemUpdate,
)
from app.core.database import get_session
from app.core.exceptions import NotFoundError
from app.core.logging import logger
from app.models.deal import Deal
from app.models.research_item import ResearchItem
from app.utils.cik_lookup import (
    extract_stock_ticker,
    resolve_cik,
)
from app.utils.sec_fetcher import fetch_sec_filings_for_deal

router = APIRouter(prefix="/research", tags=["research"])


# ── Response schemas for SEC operations ──────────────────────────


class SECFetchResponse(BaseModel):
    """Response from a SEC filing fetch operation."""

    fetched: int
    skipped: int
    errors: list[str]
    target_result: dict | None = None
    acquirer_result: dict | None = None


class CIKLookupResponse(BaseModel):
    """Response from a CIK lookup."""

    cik: str | None
    ticker: str
    message: str | None = None


# ── Research item CRUD ───────────────────────────────────────────


@router.get("/{deal_id}", response_model=list[ResearchItemResponse])
def list_research_items(
    deal_id: int,
    research_type: str | None = Query(None),
    q: str | None = Query(None, description="Search in title and content"),
    sort: str = Query("date_added", description="Sort field"),
    direction: str = Query("DESC", description="Sort direction"),
    session: Session = Depends(get_session),
) -> list[ResearchItemResponse]:
    """List research items for a deal, optionally filtered and searched."""
    query = select(ResearchItem).where(ResearchItem.deal_id == deal_id)

    if research_type:
        query = query.where(ResearchItem.research_type == research_type)

    if q:
        query = query.where(
            (col(ResearchItem.title).contains(q))
            | (col(ResearchItem.text_content).contains(q))
        )

    # Sort
    allowed_sorts = {
        "title": ResearchItem.title,
        "research_type": ResearchItem.research_type,
        "date_published": ResearchItem.date_published,
        "date_added": ResearchItem.date_added,
        "source_name": ResearchItem.source_name,
    }
    sort_col = allowed_sorts.get(sort, ResearchItem.date_added)
    if direction.upper() == "ASC":
        query = query.order_by(sort_col.asc())
    else:
        query = query.order_by(sort_col.desc())

    items = session.exec(query).all()
    logger.debug("Listed %d research items for deal %d", len(items), deal_id)
    return [ResearchItemResponse.model_validate(item) for item in items]


@router.get("/{deal_id}/type-counts")
def get_type_counts(
    deal_id: int,
    session: Session = Depends(get_session),
) -> dict[str, int]:
    """Get counts of research items grouped by type for a deal."""
    items = session.exec(
        select(ResearchItem.research_type).where(
            ResearchItem.deal_id == deal_id
        )
    ).all()

    counts: dict[str, int] = {}
    for rt in items:
        counts[rt] = counts.get(rt, 0) + 1
    return counts


@router.get("/item/{item_id}", response_model=ResearchItemResponse)
def get_research_item(
    item_id: int,
    session: Session = Depends(get_session),
) -> ResearchItemResponse:
    """Get a single research item by ID (including full text content)."""
    item = session.get(ResearchItem, item_id)
    if not item:
        raise NotFoundError("ResearchItem", item_id)
    return ResearchItemResponse.model_validate(item)


@router.post("/{deal_id}", response_model=ResearchItemResponse, status_code=201)
def create_research_item(
    deal_id: int,
    payload: ResearchItemCreate,
    session: Session = Depends(get_session),
) -> ResearchItemResponse:
    """Add a research item to a deal."""
    deal = session.get(Deal, deal_id)
    if not deal:
        raise NotFoundError("Deal", deal_id)

    item = ResearchItem(deal_id=deal_id, **payload.model_dump())
    session.add(item)
    session.commit()
    session.refresh(item)

    logger.info(
        "Created research item %d for deal %d: %s", item.id, deal_id, item.title
    )
    return ResearchItemResponse.model_validate(item)


@router.patch("/item/{item_id}", response_model=ResearchItemResponse)
def update_research_item(
    item_id: int,
    payload: ResearchItemUpdate,
    session: Session = Depends(get_session),
) -> ResearchItemResponse:
    """Update a research item."""
    item = session.get(ResearchItem, item_id)
    if not item:
        raise NotFoundError("ResearchItem", item_id)

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(item, field, value)

    session.add(item)
    session.commit()
    session.refresh(item)

    logger.info("Updated research item %d", item_id)
    return ResearchItemResponse.model_validate(item)


@router.delete("/item/{item_id}", status_code=204)
def delete_research_item(
    item_id: int,
    session: Session = Depends(get_session),
) -> None:
    """Delete a research item."""
    item = session.get(ResearchItem, item_id)
    if not item:
        raise NotFoundError("ResearchItem", item_id)

    session.delete(item)
    session.commit()
    logger.info("Deleted research item %d", item_id)


# ── SEC EDGAR integration ────────────────────────────────────────


@router.post("/{deal_id}/fetch-sec", response_model=SECFetchResponse)
def fetch_sec(
    deal_id: int,
    session: Session = Depends(get_session),
) -> SECFetchResponse:
    """Fetch SEC filings for this deal — both target and acquirer.

    Auto-fetches all M&A-relevant filings from SEC EDGAR,
    deduplicates against existing items, and stores new ones.
    """
    deal = session.get(Deal, deal_id)
    if not deal:
        raise NotFoundError("Deal", deal_id)

    has_target_cik = bool(deal.target_cik)
    has_acquirer_cik = bool(deal.acquirer_cik)

    if not has_target_cik and not has_acquirer_cik:
        return SECFetchResponse(
            fetched=0,
            skipped=0,
            errors=[
                "No CIK available. Edit the deal and add a US Equity ticker."
            ],
        )

    # Get existing accession numbers to avoid duplicates
    existing_items = session.exec(
        select(ResearchItem.accession_number)
        .where(ResearchItem.deal_id == deal_id)
        .where(ResearchItem.research_type == "SEC filing")
    ).all()
    existing_accessions = {acc for acc in existing_items if acc}

    total_fetched = 0
    total_skipped = 0
    all_errors: list[str] = []
    target_result_dict: dict | None = None
    acquirer_result_dict: dict | None = None

    # Fetch target filings
    if has_target_cik:
        target_label = (
            extract_stock_ticker(deal.target_ticker or "") or "TARGET"
        )
        logger.info(
            "Fetching SEC filings for target: %s (CIK: %s)",
            target_label,
            deal.target_cik,
        )

        result, items = fetch_sec_filings_for_deal(
            deal_id=deal.id,
            target_cik=deal.target_cik,
            target_ticker=target_label,
            existing_accessions=existing_accessions,
        )

        for item_data in items:
            pub_date = item_data.pop("date_published", None)
            if isinstance(pub_date, str) and pub_date:
                try:
                    pub_date = datetime.strptime(
                        pub_date[:10], "%Y-%m-%d"
                    ).date()
                except ValueError:
                    pub_date = None

            session.add(ResearchItem(date_published=pub_date, **item_data))

        total_fetched += result.fetched
        total_skipped += result.skipped
        all_errors.extend(result.errors)
        target_result_dict = {
            "fetched": result.fetched,
            "skipped": result.skipped,
            "errors": result.errors,
            "label": target_label,
        }

    # Fetch acquirer filings
    if has_acquirer_cik:
        acquirer_label = (
            extract_stock_ticker(deal.acquirer_ticker or "") or "ACQUIRER"
        )
        logger.info(
            "Fetching SEC filings for acquirer: %s (CIK: %s)",
            acquirer_label,
            deal.acquirer_cik,
        )

        result, items = fetch_sec_filings_for_deal(
            deal_id=deal.id,
            target_cik=deal.acquirer_cik,
            target_ticker=acquirer_label,
            existing_accessions=existing_accessions,
        )

        for item_data in items:
            pub_date = item_data.pop("date_published", None)
            if isinstance(pub_date, str) and pub_date:
                try:
                    pub_date = datetime.strptime(
                        pub_date[:10], "%Y-%m-%d"
                    ).date()
                except ValueError:
                    pub_date = None

            session.add(ResearchItem(date_published=pub_date, **item_data))

        total_fetched += result.fetched
        total_skipped += result.skipped
        all_errors.extend(result.errors)
        acquirer_result_dict = {
            "fetched": result.fetched,
            "skipped": result.skipped,
            "errors": result.errors,
            "label": acquirer_label,
        }

    # Info messages about missing CIKs
    if not has_target_cik:
        all_errors.append(
            "No target CIK — only acquirer filings were fetched."
        )
    if not has_acquirer_cik:
        all_errors.append(
            "No acquirer CIK — only target filings were fetched. "
            "Add a US acquirer ticker to also fetch acquirer filings."
        )

    # Update last fetch timestamp
    deal.last_sec_fetch = datetime.now()
    session.add(deal)
    session.commit()

    logger.info(
        "SEC fetch for deal %d complete: fetched=%d, skipped=%d",
        deal_id,
        total_fetched,
        total_skipped,
    )

    return SECFetchResponse(
        fetched=total_fetched,
        skipped=total_skipped,
        errors=all_errors,
        target_result=target_result_dict,
        acquirer_result=acquirer_result_dict,
    )


# ── CIK Lookup ───────────────────────────────────────────────────


@router.get("/cik-lookup/{ticker:path}", response_model=CIKLookupResponse)
def api_cik_lookup(ticker: str) -> CIKLookupResponse:
    """Look up SEC CIK for a Bloomberg or plain ticker."""
    result = resolve_cik(ticker)
    return CIKLookupResponse(
        cik=result.cik,
        ticker=result.ticker,
        message=result.message,
    )
