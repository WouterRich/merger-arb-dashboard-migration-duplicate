"""Analysis, custom prompts, and deal export API routes."""

from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, Depends, UploadFile, File
from fastapi.responses import FileResponse, StreamingResponse
from sqlmodel import Session, col, select

from app.api.schemas.common import (
    CustomPromptResponse,
    CustomPromptUpdate,
    DealAnalysisResponse,
)
from app.core.config import get_settings
from app.core.database import get_session
from app.core.exceptions import NotFoundError
from app.core.logging import logger
from app.models.calendar_event import CalendarEvent
from app.models.custom_prompt import CustomPrompt
from app.models.deal import Deal
from app.models.deal_analysis import DealAnalysis
from app.models.research_item import ResearchItem
from app.utils.exporter import export_deal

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


@router.post("/analysis/{deal_id}/upload", response_model=DealAnalysisResponse)
async def upload_analysis_file(
    deal_id: int,
    file: UploadFile = File(...),
    session: Session = Depends(get_session),
) -> DealAnalysisResponse:
    """Upload a PDF (or other file) as the analysis document for a deal."""
    deal = session.get(Deal, deal_id)
    if not deal:
        raise NotFoundError("Deal", deal_id)

    settings = get_settings()
    analysis_dir = Path(settings.upload_dir) / "analysis"
    analysis_dir.mkdir(parents=True, exist_ok=True)

    # Build safe filename
    ticker = (deal.target_ticker or "DEAL").replace(" ", "_")
    ext = Path(file.filename or "file").suffix or ".pdf"
    safe_name = f"{ticker}_{deal_id}_analysis{ext}"
    dest = analysis_dir / safe_name

    # Write file
    contents = await file.read()
    dest.write_bytes(contents)
    logger.info("Uploaded analysis file for deal %d: %s (%d bytes)", deal_id, safe_name, len(contents))

    # Upsert analysis row
    analysis = session.exec(
        select(DealAnalysis).where(DealAnalysis.deal_id == deal_id)
    ).first()

    if analysis:
        analysis.analysis_file_path = str(dest)
        analysis.generated_date = datetime.now()
    else:
        analysis = DealAnalysis(
            deal_id=deal_id,
            analysis_file_path=str(dest),
        )

    session.add(analysis)
    session.commit()
    session.refresh(analysis)

    return DealAnalysisResponse.model_validate(analysis)


@router.get("/analysis/{deal_id}/file")
def serve_analysis_file(
    deal_id: int,
    session: Session = Depends(get_session),
) -> FileResponse:
    """Serve the uploaded analysis file for inline viewing."""
    analysis = session.exec(
        select(DealAnalysis).where(DealAnalysis.deal_id == deal_id)
    ).first()
    if not analysis or not analysis.analysis_file_path:
        raise NotFoundError("Analysis file", deal_id)

    file_path = Path(analysis.analysis_file_path)
    if not file_path.exists():
        raise NotFoundError("Analysis file on disk", deal_id)

    # Determine media type
    suffix = file_path.suffix.lower()
    media_types = {
        ".pdf": "application/pdf",
        ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".doc": "application/msword",
        ".txt": "text/plain",
        ".md": "text/markdown",
    }
    media_type = media_types.get(suffix, "application/octet-stream")

    return FileResponse(
        path=str(file_path),
        media_type=media_type,
        filename=file_path.name,
        headers={"Content-Disposition": f'inline; filename="{file_path.name}"'},
    )


# ── Deal export (AI-ready ZIP) ───────────────────────────────────


@router.get("/export/{deal_id}")
def export_deal_zip(
    deal_id: int,
    session: Session = Depends(get_session),
) -> StreamingResponse:
    """Export a deal and all its research as an AI-ready ZIP file.

    Returns a ZIP containing:
      - PROMPT_1_Deal_Analysis.txt (pre-filled merger arb prompt)
      - PROMPT_2_Calendar_Events.txt (pre-filled calendar prompt)
      - RESEARCH_CONTENT.txt (deal overview + all filing texts)
      - uploaded_files/ (original uploaded files)
      - README.txt (step-by-step AI workflow)
    """
    deal = session.get(Deal, deal_id)
    if not deal:
        raise NotFoundError("Deal", deal_id)

    # Gather all related data
    items = session.exec(
        select(ResearchItem)
        .where(ResearchItem.deal_id == deal_id)
        .order_by(col(ResearchItem.date_published).desc())
    ).all()

    events = session.exec(
        select(CalendarEvent)
        .where(CalendarEvent.deal_id == deal_id)
        .order_by(col(CalendarEvent.event_date))
    ).all()

    analysis = session.exec(
        select(DealAnalysis).where(DealAnalysis.deal_id == deal_id)
    ).first()

    # Build prompt getter that reads from DB
    def prompt_getter(prompt_key: str) -> str:
        prompt = session.exec(
            select(CustomPrompt).where(CustomPrompt.prompt_key == prompt_key)
        ).first()
        return prompt.prompt_text if prompt else ""

    settings = get_settings()
    upload_dir = str(settings.upload_dir)

    zip_buffer = export_deal(
        deal=deal,
        items=list(items),
        events=list(events),
        analysis=analysis,
        upload_dir=upload_dir,
        prompt_getter=prompt_getter,
    )

    # Build filename
    ticker = deal.target_ticker or "DEAL"
    short_ticker = ticker.split()[0] if ticker else "DEAL"
    date_str = datetime.now().strftime("%Y-%m-%d")
    filename = f"{short_ticker}_AI_EXPORT_{date_str}.zip"

    return StreamingResponse(
        zip_buffer,
        media_type="application/zip",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
        },
    )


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


# ── Prompt Seeding ───────────────────────────────────────────────


def seed_default_prompts(session: Session) -> None:
    """Seed default prompt templates into the database if they don't exist.

    Called once at application startup.
    """
    from app.utils.default_prompts import ALL_DEFAULT_PROMPTS

    existing_keys = set(
        session.exec(select(CustomPrompt.prompt_key)).all()
    )

    count = 0
    for key, (name, text) in ALL_DEFAULT_PROMPTS.items():
        if key in existing_keys:
            continue
        prompt = CustomPrompt(
            prompt_key=key,
            prompt_name=name,
            prompt_text=text,
        )
        session.add(prompt)
        count += 1

    if count > 0:
        session.commit()
        logger.info("Seeded %d default prompt templates", count)
    else:
        logger.debug("All default prompts already present")
