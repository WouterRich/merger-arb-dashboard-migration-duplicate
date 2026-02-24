"""Deal Exporter — AI-chatbot-optimised export for M&A research.

Produces a ZIP with:
  PROMPT_1_Deal_Analysis.txt    - Full merger arb prompt, pre-filled with deal specifics
  PROMPT_2_Calendar_Events.txt  - Calendar extraction prompt, pre-filled
  RESEARCH_CONTENT.txt          - Single file: deal summary + ALL filing texts + uploaded text
  uploaded_files/               - Original uploaded files (PDF, DOCX, etc.)
  pdf_files/                    - All PDF files separately (for direct AI upload)
  README.txt                    - Step-by-step AI workflow instructions
"""

import io
import os
import re
import zipfile
from datetime import datetime
from pathlib import Path

from app.core.logging import logger
from app.models.calendar_event import CalendarEvent
from app.models.deal import Deal
from app.models.deal_analysis import DealAnalysis
from app.models.research_item import ResearchItem


def _clean_ticker(ticker_str: str | None) -> str:
    """Extract short ticker from Bloomberg-style ticker."""
    if not ticker_str:
        return "DEAL"
    parts = ticker_str.strip().split()
    return parts[0] if parts else "DEAL"


def _safe_filename(title: str, max_len: int = 60) -> str:
    """Create a safe filename from a title string."""
    safe = re.sub(r"[^\w\s-]", "", title[:max_len]).strip()
    return re.sub(r"\s+", "_", safe) or "document"


def _resolve_file_path(file_path: str, upload_dir: str) -> str | None:
    """Resolve a research item's file_path to an actual path on disk.

    Handles both cases:
      - file_path is already a full/relative path (e.g. ``uploads/research/1/file.pdf``)
      - file_path is relative to upload_dir (legacy)

    Returns the resolved path if the file exists, else None.
    """
    if os.path.exists(file_path):
        return file_path

    joined = os.path.join(upload_dir, file_path)
    if os.path.exists(joined):
        return joined

    return None


def _build_placeholders(deal: Deal) -> dict[str, str]:
    """Build placeholder dict for prompt template formatting."""
    target = deal.target_company or "the target company"
    acquirer = deal.acquirer_company or "the acquiring company"
    ticker = _clean_ticker(deal.target_ticker)

    deal_type = deal.deal_type or "N/A"
    currency = deal.deal_currency or "USD"
    terms_parts = [deal_type]
    if deal.deal_price:
        terms_parts.append(f"value {currency} {deal.deal_price}")
    if deal.cash_per_share:
        terms_parts.append(f"cash per share: {currency} {deal.cash_per_share}")
    if deal.exchange_ratio:
        terms_parts.append(f"exchange ratio: {deal.exchange_ratio}")
    deal_terms = ", ".join(terms_parts)

    return {
        "TARGET": f"{target} ({ticker})",
        "ACQUIRER": acquirer,
        "DATE": str(deal.announcement_date) if deal.announcement_date else "N/A",
        "DEAL_TERMS": deal_terms,
        "EXPECTED_CLOSE": (
            str(deal.expected_close_date) if deal.expected_close_date else "N/A"
        ),
        "OUTSIDE_DATE": "See merger agreement",
        "JURISDICTIONS": "Determine from filings",
    }


# ═══════════════════════════════════════════════════════════════════════════
# Export Functions
# ═══════════════════════════════════════════════════════════════════════════


def export_deal(
    deal: Deal,
    items: list[ResearchItem],
    events: list[CalendarEvent],
    analysis: DealAnalysis | None,
    upload_dir: str,
    prompt_getter: "callable",
) -> io.BytesIO:
    """Export a deal as an AI-chatbot-optimised ZIP package."""
    ticker = _clean_ticker(deal.target_ticker)
    placeholders = _build_placeholders(deal)

    zip_buffer = io.BytesIO()
    with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zf:

        # 1. Deal Analysis prompt
        prompt_deal = _get_filled_prompt(
            "deal_analysis", deal.region or "NA", placeholders, prompt_getter,
        )
        zf.writestr("PROMPT_1_Deal_Analysis.txt", prompt_deal)

        # 2. Calendar Events prompt
        prompt_cal = _get_filled_prompt(
            "calendar_events", deal.region or "NA", placeholders, prompt_getter,
        )
        zf.writestr("PROMPT_2_Calendar_Events.txt", prompt_cal)

        # 3. Single combined research context file
        context = _build_research_context(deal, items, events, analysis)
        zf.writestr("RESEARCH_CONTENT.txt", context)

        # 4. Original uploaded files + separate PDF folder
        uploaded_items = [i for i in items if i.file_path]
        pdf_count = 0

        for item in uploaded_items:
            resolved = _resolve_file_path(item.file_path, upload_dir)
            if not resolved:
                logger.warning(
                    "File not found for research item %d: %s",
                    item.id, item.file_path,
                )
                continue

            ext = item.file_type or "bin"
            safe_title = _safe_filename(item.title, 60)
            zip_name = f"{safe_title}.{ext}"

            # Add to uploaded_files/
            zf.write(resolved, f"uploaded_files/{zip_name}")

            # Also add PDFs to pdf_files/ for easy AI upload
            if ext.lower() == "pdf":
                zf.write(resolved, f"pdf_files/{zip_name}")
                pdf_count += 1

        if pdf_count > 0:
            logger.info("Included %d PDF(s) in pdf_files/ folder", pdf_count)

        # 5. README
        readme = _build_readme(deal, items, uploaded_items, pdf_count)
        zf.writestr("README.txt", readme)

    zip_buffer.seek(0)
    logger.info(
        "Exported deal %d (%s): %d research items, %d events, %d PDFs",
        deal.id, ticker, len(items), len(events), pdf_count,
    )
    return zip_buffer


def _get_filled_prompt(
    base_key: str,
    region: str,
    placeholders: dict[str, str],
    prompt_getter: "callable",
) -> str:
    """Get a prompt template filled with deal placeholders."""
    from app.utils.default_prompts import get_prompt_key

    key = get_prompt_key(base_key, region)
    template = prompt_getter(key)

    if not template:
        from app.utils.default_prompts import ALL_DEFAULT_PROMPTS
        entry = ALL_DEFAULT_PROMPTS.get(key)
        template = entry[1] if entry else ""

    try:
        return template.format(**placeholders)
    except KeyError:
        return template


# ═══════════════════════════════════════════════════════════════════════════
# RESEARCH_CONTENT.txt Builder
# ═══════════════════════════════════════════════════════════════════════════


def _build_research_context(
    deal: Deal,
    items: list[ResearchItem],
    events: list[CalendarEvent],
    analysis: DealAnalysis | None,
) -> str:
    """Build single text file with ALL research content."""
    ticker = _clean_ticker(deal.target_ticker)
    lines: list[str] = []

    # ── DEAL OVERVIEW ──
    lines.append("=" * 80)
    lines.append("DEAL OVERVIEW")
    lines.append("=" * 80)
    lines.append("")

    fields = [
        ("Target Company", deal.target_company),
        ("Target Ticker", deal.target_ticker),
        ("Target CIK", deal.target_cik),
        ("Acquirer", deal.acquirer_company),
        ("Acquirer Ticker", deal.acquirer_ticker),
        ("Deal Type", deal.deal_type),
        (
            "Deal Price",
            f"{deal.deal_currency or 'USD'} {deal.deal_price}"
            if deal.deal_price
            else "N/A",
        ),
        ("Cash Per Share", deal.cash_per_share or "N/A"),
        ("Exchange Ratio", deal.exchange_ratio or "N/A"),
        ("Target Last Price", deal.target_last_price or "N/A"),
        ("Acquirer Last Price", deal.acquirer_last_price or "N/A"),
        ("Announcement Date", deal.announcement_date),
        ("Expected Close Date", deal.expected_close_date),
        ("Region", deal.region),
        ("Status", deal.status),
        ("CVR", deal.cvr or "None"),
    ]
    for label, value in fields:
        lines.append(f"  {label:25s}: {value or 'N/A'}")

    if deal.investment_thesis:
        lines.append("")
        lines.append(f"  Investment Thesis: {deal.investment_thesis}")
    if deal.notes:
        lines.append("")
        lines.append(f"  Notes: {deal.notes}")

    lines.append("")
    lines.append("")

    # ── TABLE OF CONTENTS ──
    sec_items = [i for i in items if i.research_type == "SEC filing"]
    uploaded_items = [i for i in items if i.file_path]
    other_items = [
        i for i in items
        if i.research_type != "SEC filing" and not i.file_path and i.text_content
    ]

    lines.append("=" * 80)
    lines.append("TABLE OF CONTENTS")
    lines.append("=" * 80)
    lines.append("")
    lines.append(f"  SEC Filings: {len(sec_items)}")
    lines.append(f"  Uploaded Files: {len(uploaded_items)}")
    lines.append(f"  Other Research: {len(other_items)}")
    lines.append(f"  Calendar Events: {len(events)}")
    lines.append("")

    for i, item in enumerate(sec_items, 1):
        desc = item.filing_description or ""
        ftype = item.filing_type or ""
        pub = str(item.date_published) if item.date_published else "?"
        lines.append(f"  SEC {i:3d}. [{ftype:12s}] ({pub:10s}) {desc}")

    if uploaded_items:
        lines.append("")
        for i, item in enumerate(uploaded_items, 1):
            ext = (item.file_type or "?").upper()
            lines.append(f"  UPL {i:3d}. [{ext:5s}] {item.title}")

    if other_items:
        lines.append("")
        for i, item in enumerate(other_items, 1):
            lines.append(f"  OTH {i:3d}. {item.title}")

    lines.append("")
    lines.append("")

    # ── SEC FILINGS (FULL TEXT) ──
    lines.append("=" * 80)
    lines.append("SEC FILINGS - FULL TEXT")
    lines.append("=" * 80)

    for i, item in enumerate(sec_items, 1):
        desc = item.filing_description or ""
        pub = str(item.date_published) if item.date_published else "?"
        lines.append("")
        lines.append("-" * 80)
        lines.append(
            f"SEC FILING {i}: {item.filing_type} ({pub}) - {desc}"
        )
        lines.append(f"Title: {item.title}")
        lines.append(f"URL: {item.url or 'N/A'}")
        lines.append(f"Accession: {item.accession_number or 'N/A'}")
        lines.append("-" * 80)
        lines.append("")

        if item.text_content:
            lines.append(item.text_content)
        else:
            lines.append("[No text content available for this filing]")
        lines.append("")

    # ── UPLOADED RESEARCH DOCUMENTS ──
    uploaded_with_text = [i for i in uploaded_items if i.text_content]
    uploaded_no_text = [i for i in uploaded_items if not i.text_content]

    if uploaded_items:
        lines.append("")
        lines.append("=" * 80)
        lines.append("UPLOADED RESEARCH DOCUMENTS")
        lines.append("=" * 80)

        for i, item in enumerate(uploaded_with_text, 1):
            lines.append("")
            lines.append("-" * 80)
            lines.append(f"UPLOADED DOCUMENT {i}: {item.title}")
            lines.append(f"Type: {(item.file_type or '?').upper()}")
            pub = str(item.date_published) if item.date_published else "N/A"
            lines.append(f"Date: {pub}")
            lines.append(f"Source: {item.source_name or 'N/A'}")
            lines.append("-" * 80)
            lines.append("")
            lines.append(item.text_content)
            lines.append("")

        if uploaded_no_text:
            lines.append("")
            lines.append("--- FILES WITHOUT EXTRACTABLE TEXT ---")
            lines.append(
                "(Upload these separately to the AI chatbot "
                "from the uploaded_files/ or pdf_files/ folder)"
            )
            lines.append("")
            for item in uploaded_no_text:
                ext = (item.file_type or "?").upper()
                lines.append(f"  - {item.title} ({ext})")

    # ── OTHER RESEARCH ──
    if other_items:
        lines.append("")
        lines.append("=" * 80)
        lines.append("OTHER RESEARCH ITEMS")
        lines.append("=" * 80)

        for i, item in enumerate(other_items, 1):
            lines.append("")
            lines.append("-" * 80)
            lines.append(f"RESEARCH {i}: {item.title}")
            lines.append(f"Type: {item.research_type}")
            pub = str(item.date_published) if item.date_published else "N/A"
            lines.append(f"Date: {pub}")
            lines.append(f"Source: {item.source_name or 'N/A'}")
            lines.append(f"URL: {item.url or 'N/A'}")
            lines.append("-" * 80)
            lines.append("")
            lines.append(item.text_content)
            lines.append("")

    # ── CALENDAR EVENTS ──
    if events:
        lines.append("")
        lines.append("=" * 80)
        lines.append("EXISTING CALENDAR EVENTS")
        lines.append("=" * 80)
        lines.append("")
        for e in events:
            edate = str(e.event_date) if e.event_date else "?"
            etype = e.event_type or ""
            lines.append(f"  {edate:12s} | {etype:15s} | {e.event_title}")
            if e.description:
                lines.append(f"  {'':12s} | {'':15s} | {e.description}")
        lines.append("")

    # ── EXISTING ANALYSIS ──
    if analysis and analysis.analysis_text:
        lines.append("")
        lines.append("=" * 80)
        lines.append("EXISTING DEAL ANALYSIS")
        lines.append("=" * 80)
        gen = (
            str(analysis.generated_date)
            if analysis.generated_date
            else "N/A"
        )
        lines.append(f"Generated: {gen}")
        lines.append("")
        lines.append(analysis.analysis_text)
        lines.append("")

    # ── END ──
    lines.append("")
    lines.append("=" * 80)
    lines.append(
        f"END OF RESEARCH EXPORT - Generated "
        f"{datetime.now().strftime('%Y-%m-%d %H:%M')}"
    )
    lines.append("=" * 80)

    return "\n".join(lines)


# ═══════════════════════════════════════════════════════════════════════════
# README Builder
# ═══════════════════════════════════════════════════════════════════════════


def _build_readme(
    deal: Deal,
    items: list[ResearchItem],
    uploaded_items: list[ResearchItem],
    pdf_count: int = 0,
) -> str:
    """Build the README.txt with workflow instructions."""
    ticker = _clean_ticker(deal.target_ticker)
    target = deal.target_company or ticker
    sec_count = sum(1 for i in items if i.research_type == "SEC filing")
    upload_count = len(uploaded_items)

    has_uploads_without_text = any(
        i.file_path and not i.text_content for i in items
    )

    upload_note = ""
    if has_uploads_without_text:
        upload_note = "\n   - Each file from uploaded_files/ folder"

    pdf_contents_line = ""
    if pdf_count > 0:
        pdf_contents_line = (
            f"  pdf_files/                    {pdf_count} PDF(s) "
            "for direct AI upload\n"
        )

    pdf_upload_note = ""
    if pdf_count > 0:
        pdf_upload_note = (
            "\n   - PDF files from pdf_files/ folder "
            "(for direct AI analysis)"
        )

    pdf_note_section = ""
    if pdf_count > 0:
        pdf_note_section = (
            f"\n- pdf_files/ contains {pdf_count} PDF(s) separately "
            "for convenience.\n"
            "  Upload these directly to AI chatbots that accept PDF input.\n"
        )

    separator = "=" * 55
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M")

    return (
        f"M&A RESEARCH EXPORT - AI ANALYSIS PACKAGE\n"
        f"{separator}\n"
        f"Deal: {target} ({ticker})\n"
        f"Acquirer: {deal.acquirer_company or 'N/A'}\n"
        f"Export: {now_str}\n"
        f"\n"
        f"CONTENTS:\n"
        f"  PROMPT_1_Deal_Analysis.txt    Full merger arb prompt (pre-filled)\n"
        f"  PROMPT_2_Calendar_Events.txt  Calendar extraction prompt (pre-filled)\n"
        f"  RESEARCH_CONTENT.txt          All text: deal info + {sec_count} SEC filings + uploaded text\n"
        f"  uploaded_files/               {upload_count} original file(s) (PDF, DOCX, etc.)\n"
        f"{pdf_contents_line}"
        f"  README.txt                    This file\n"
        f"\n"
        f"{separator}\n"
        f"WORKFLOW A: DEAL / REGULATORY ANALYSIS (Deep Research)\n"
        f"{separator}\n"
        f"\n"
        f"Step 1. Open ChatGPT Deep Research (or Claude, etc.)\n"
        f"\n"
        f"Step 2. Upload files:\n"
        f"   - RESEARCH_CONTENT.txt  (contains ALL text content){upload_note}{pdf_upload_note}\n"
        f"\n"
        f"Step 3. Copy the FULL contents of PROMPT_1_Deal_Analysis.txt\n"
        f"\n"
        f"Step 4. Paste as your message and send\n"
        f"\n"
        f"Step 5. When complete, copy the AI output\n"
        f"\n"
        f"Step 6. Dashboard -> Analysis page -> paste into Import\n"
        f"\n"
        f"{separator}\n"
        f"WORKFLOW B: CALENDAR EVENT EXTRACTION\n"
        f"{separator}\n"
        f"\n"
        f"Step 1. Open your AI chatbot (Claude, ChatGPT, etc.)\n"
        f"\n"
        f"Step 2. Upload files:\n"
        f"   - RESEARCH_CONTENT.txt{upload_note}\n"
        f"\n"
        f"Step 3. Copy the FULL contents of PROMPT_2_Calendar_Events.txt\n"
        f"\n"
        f"Step 4. Paste as your message and send\n"
        f"\n"
        f"Step 5. The AI will return a JSON list of events\n"
        f"\n"
        f"Step 6. Dashboard -> Calendar -> import the events\n"
        f"\n"
        f"{separator}\n"
        f"NOTES\n"
        f"{separator}\n"
        f"\n"
        f"- RESEARCH_CONTENT.txt contains all text from all SEC filings\n"
        f"  and any text extracted from uploaded PDFs/DOCX files.\n"
        f"  This is your primary data file.\n"
        f"\n"
        f"- Files in uploaded_files/ are the original files.\n"
        f"  Upload these separately if the AI chatbot supports it.\n"
        f"{pdf_note_section}"
        f"\n"
        f"- The prompts are pre-filled with your deal details.\n"
        f"  No editing needed - just copy-paste and send.\n"
    )
