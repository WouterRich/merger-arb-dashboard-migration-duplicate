"""Analysis and custom prompts API routes."""

from datetime import datetime

from fastapi import APIRouter, Depends
from sqlmodel import Session, select

from app.api.schemas.common import (
    CustomPromptResponse,
    CustomPromptUpdate,
    DealAnalysisResponse,
)
from app.core.database import get_session
from app.core.exceptions import NotFoundError
from app.core.logging import logger
from app.models.custom_prompt import CustomPrompt
from app.models.deal import Deal
from app.models.deal_analysis import DealAnalysis

router = APIRouter(tags=["analysis"])


# ── Deal analysis ────────────────────────────────────────────────


@router.get("/analysis/{deal_id}", response_model=DealAnalysisResponse | None)
def get_analysis(
    deal_id: int,
    session: Session = Depends(get_session),
) -> DealAnalysisResponse | None:
    """Get the analysis for a deal (if it exists)."""
    analysis = session.exec(
        select(DealAnalysis).where(DealAnalysis.deal_id == deal_id)
    ).first()
    if not analysis:
        return None
    return DealAnalysisResponse.model_validate(analysis)


@router.put("/analysis/{deal_id}", response_model=DealAnalysisResponse)
def save_analysis(
    deal_id: int,
    analysis_text: str,
    analysis_file_path: str | None = None,
    session: Session = Depends(get_session),
) -> DealAnalysisResponse:
    """Save or update the analysis for a deal."""
    deal = session.get(Deal, deal_id)
    if not deal:
        raise NotFoundError("Deal", deal_id)

    analysis = session.exec(
        select(DealAnalysis).where(DealAnalysis.deal_id == deal_id)
    ).first()

    if analysis:
        analysis.analysis_text = analysis_text
        analysis.analysis_file_path = analysis_file_path
        analysis.generated_date = datetime.now()
    else:
        analysis = DealAnalysis(
            deal_id=deal_id,
            analysis_text=analysis_text,
            analysis_file_path=analysis_file_path,
        )

    session.add(analysis)
    session.commit()
    session.refresh(analysis)

    logger.info("Saved analysis for deal %d", deal_id)
    return DealAnalysisResponse.model_validate(analysis)


# ── Custom prompts ───────────────────────────────────────────────


@router.get("/prompts", response_model=list[CustomPromptResponse])
def list_prompts(
    session: Session = Depends(get_session),
) -> list[CustomPromptResponse]:
    """List all custom prompts."""
    prompts = session.exec(select(CustomPrompt)).all()
    return [CustomPromptResponse.model_validate(p) for p in prompts]


@router.get("/prompts/{prompt_key}", response_model=CustomPromptResponse)
def get_prompt(
    prompt_key: str,
    session: Session = Depends(get_session),
) -> CustomPromptResponse:
    """Get a custom prompt by key."""
    prompt = session.exec(
        select(CustomPrompt).where(CustomPrompt.prompt_key == prompt_key)
    ).first()
    if not prompt:
        raise NotFoundError("CustomPrompt", prompt_key)
    return CustomPromptResponse.model_validate(prompt)


@router.patch("/prompts/{prompt_key}", response_model=CustomPromptResponse)
def update_prompt(
    prompt_key: str,
    payload: CustomPromptUpdate,
    session: Session = Depends(get_session),
) -> CustomPromptResponse:
    """Update a custom prompt."""
    prompt = session.exec(
        select(CustomPrompt).where(CustomPrompt.prompt_key == prompt_key)
    ).first()
    if not prompt:
        raise NotFoundError("CustomPrompt", prompt_key)

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(prompt, field, value)
    prompt.last_updated = datetime.now()

    session.add(prompt)
    session.commit()
    session.refresh(prompt)

    logger.info("Updated prompt '%s'", prompt_key)
    return CustomPromptResponse.model_validate(prompt)
