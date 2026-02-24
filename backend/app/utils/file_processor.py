"""File processing utility — text extraction from PDF, DOCX, and plain text files.

Supports:
  - PDF → text via PyPDF2
  - DOCX → text via python-docx
  - TXT/MD → direct read
  - Other types → stored without text extraction

Raises on disk I/O errors; returns empty string when extraction
finds no text (e.g. scanned-image PDFs).
"""

from pathlib import Path

from app.core.logging import logger

# Allowed extensions and their MIME types
ALLOWED_EXTENSIONS: dict[str, str] = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".doc": "application/msword",
    ".txt": "text/plain",
    ".md": "text/markdown",
    ".csv": "text/csv",
    ".html": "text/html",
    ".htm": "text/html",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
}

MAX_FILE_SIZE_MB = 50
MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024


def validate_file(filename: str, file_size: int) -> str:
    """Validate file extension and size. Returns the normalised extension.

    Raises ``ValueError`` on invalid file type or oversized file.
    """
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise ValueError(
            f"Unsupported file type '{ext}'. "
            f"Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}"
        )
    if file_size > MAX_FILE_SIZE_BYTES:
        raise ValueError(
            f"File too large ({file_size / 1024 / 1024:.1f} MB). "
            f"Maximum: {MAX_FILE_SIZE_MB} MB."
        )
    return ext


def extract_text_from_pdf(file_path: Path) -> str:
    """Extract text from a PDF file using PyPDF2."""
    try:
        from PyPDF2 import PdfReader

        reader = PdfReader(str(file_path))
        pages: list[str] = []
        for i, page in enumerate(reader.pages):
            text = page.extract_text() or ""
            if text.strip():
                pages.append(f"--- Page {i + 1} ---\n{text.strip()}")

        result = "\n\n".join(pages)
        logger.info(
            "Extracted %d chars from %d pages of %s",
            len(result),
            len(reader.pages),
            file_path.name,
        )
        return result
    except ImportError:
        logger.warning("PyPDF2 not installed — skipping PDF text extraction")
        return ""
    except Exception as exc:
        logger.error("PDF extraction failed for %s: %s", file_path.name, exc)
        return ""


def extract_text_from_docx(file_path: Path) -> str:
    """Extract text from a DOCX file using python-docx."""
    try:
        from docx import Document

        doc = Document(str(file_path))
        paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
        result = "\n\n".join(paragraphs)
        logger.info(
            "Extracted %d chars from %d paragraphs of %s",
            len(result),
            len(paragraphs),
            file_path.name,
        )
        return result
    except ImportError:
        logger.warning("python-docx not installed — skipping DOCX text extraction")
        return ""
    except Exception as exc:
        logger.error("DOCX extraction failed for %s: %s", file_path.name, exc)
        return ""


def extract_text_from_plaintext(file_path: Path) -> str:
    """Read a plain text file (txt, md, csv, html)."""
    try:
        text = file_path.read_text(encoding="utf-8", errors="replace")
        logger.info("Read %d chars from %s", len(text), file_path.name)
        return text
    except Exception as exc:
        logger.error("Text read failed for %s: %s", file_path.name, exc)
        return ""


def extract_text(file_path: Path) -> str:
    """Extract text from a file based on its extension.

    Returns an empty string for unsupported or image-only files.
    """
    ext = file_path.suffix.lower()

    if ext == ".pdf":
        return extract_text_from_pdf(file_path)
    if ext == ".docx":
        return extract_text_from_docx(file_path)
    if ext in {".txt", ".md", ".csv", ".html", ".htm"}:
        return extract_text_from_plaintext(file_path)

    # Images and other binary formats — no text extraction
    logger.debug("No text extraction available for %s files", ext)
    return ""


def safe_filename(original: str, deal_id: int, item_id: int) -> str:
    """Build a safe, unique filename for storage.

    Format: ``{deal_id}_{item_id}_{sanitised_name}``
    """
    name = Path(original).stem
    ext = Path(original).suffix.lower()
    # Remove anything that isn't alphanumeric, dash, underscore, or dot
    safe = "".join(c if c.isalnum() or c in "-_." else "_" for c in name)
    # Truncate long names
    safe = safe[:80]
    return f"{deal_id}_{item_id}_{safe}{ext}"
