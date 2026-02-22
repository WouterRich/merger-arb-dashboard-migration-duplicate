"""SEC Filing Fetcher — Retrieves filings from SEC EDGAR.

Uses the free SEC EDGAR REST APIs (no API key required):
  - Submissions: https://data.sec.gov/submissions/CIK{padded}.json
  - Documents:   https://www.sec.gov/Archives/edgar/data/{cik}/{accession}/{doc}

Handles SEC's gzip-compressed responses by detecting the gzip magic bytes
and decompressing manually when needed.

SEC EDGAR Fair Access Policy:
  - Max 10 requests/second (we use 0.15s delay = ~6.5/sec)
  - Must declare User-Agent with company name + contact email
  - Must send Host header matching the domain
  - Must accept gzip encoding
"""

import gzip
import io
import json
import re
import time
from dataclasses import dataclass, field
from datetime import datetime
from urllib.parse import urlparse

import requests
from bs4 import BeautifulSoup, Comment, NavigableString, Tag

from app.core.logging import logger

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------

SEC_USER_AGENT = "MA-Research-Dashboard/2.0 (research-tool; contact@example.com)"
SEC_RATE_DELAY = 0.15  # seconds between requests (~6.5 req/sec)

# Filing types relevant to M&A transactions
MA_FILING_TYPES = {
    # Proxy / Merger proxy
    "DEFM14A", "PREM14A", "DEFM14C", "PREM14C",
    "DEFA14A", "DFAN14A", "DEF 14A", "PRER14A",
    # Current reports
    "8-K", "8-K/A",
    # Registration statements (domestic and foreign)
    "S-4", "S-4/A", "F-4", "F-4/A",
    # Beneficial ownership / tender offers
    "SC 13D", "SC 13D/A", "SC 13E-3", "SC 13E-3/A",
    "SC 14D-9", "SC 14D-9/A",
    "SC 14D-1", "SC 14D-1/A",
    "SC TO-T", "SC TO-T/A", "SC TO-C",
    "SC 14F-1",
    # Communications
    "425",
    # Periodic reports (useful context)
    "10-K", "10-K/A", "10-Q", "10-Q/A",
}

# Parent filing types whose index we scan for exhibits
PARENT_TYPES_FOR_EXHIBITS = {
    "8-K", "8-K/A", "S-4", "S-4/A", "F-4", "F-4/A",
    "SC TO-T", "SC TO-T/A", "SC 14D-9", "SC 14D-9/A",
    "SC 14D-1", "SC 14D-1/A",
}

# Exhibit document types we care about in M&A
MA_EXHIBIT_TYPES = {
    "EX-2.1",   # Merger agreement / Agreement and Plan of Merger
    "EX-2",     # Sometimes filed as just EX-2
    "EX-99.1",  # Press releases
    "EX-10.1",  # Material contracts (sometimes merger support agreements)
}


# ---------------------------------------------------------------------------
# Types
# ---------------------------------------------------------------------------


@dataclass
class FilingMetadata:
    """Metadata for a single SEC filing from the EDGAR submissions API."""
    form_type: str
    filing_date: str
    accession_number: str
    primary_document: str
    description: str
    document_url: str
    index_url: str


@dataclass
class ExhibitDocument:
    """An exhibit found within a parent filing."""
    exhibit_type: str
    filename: str
    doc_url: str
    description: str


@dataclass
class FetchResult:
    """Result of a SEC filing fetch operation."""
    fetched: int = 0
    skipped: int = 0
    errors: list[str] = field(default_factory=list)


# ---------------------------------------------------------------------------
# Filing Description Classifier
# ---------------------------------------------------------------------------

FILING_TYPE_DESCRIPTIONS: dict[str, str] = {
    # Proxy / Merger proxy
    "DEFM14A":    "Merger Proxy",
    "PREM14A":    "Prelim Merger Proxy",
    "DEFM14C":    "Merger Info Statement",
    "PREM14C":    "Prelim Info Statement",
    "DEFA14A":    "Proxy Supplement",
    "DFAN14A":    "Proxy Solicitation",
    "DEF 14A":    "Proxy Statement",
    "PRER14A":    "Revised Prelim Proxy",
    # Registration
    "S-4":        "Registration (S-4)",
    "S-4/A":      "Registration Amend",
    "F-4":        "Registration (F-4)",
    "F-4/A":      "Registration Amend",
    # Ownership / Tender
    "SC 13D":     "Beneficial Ownership",
    "SC 13D/A":   "Ownership Amendment",
    "SC 13E-3":   "Going Private",
    "SC 13E-3/A": "Going Private Amend",
    "SC 14D-9":   "Target Response",
    "SC 14D-9/A": "Target Response Amend",
    "SC 14D-1":   "Tender Offer",
    "SC 14D-1/A": "Tender Offer Amend",
    "SC TO-T":    "Tender Offer Statement",
    "SC TO-T/A":  "Tender Offer Amend",
    "SC TO-C":    "Tender Offer Comm",
    "SC 14F-1":   "Board Change Notice",
    # Communications
    "425":        "Deal Communication",
    # Periodic
    "10-K":       "Annual Report",
    "10-K/A":     "Annual Report Amend",
    "10-Q":       "Quarterly Report",
    "10-Q/A":     "Quarterly Report Amend",
    # Exhibits
    "EX-2.1":     "Merger Agreement",
    "EX-2":       "Merger Agreement",
    "EX-99.1":    "Press Release",
    "EX-10.1":    "Material Contract",
}

# 8-K Item numbers → short description (ordered by M&A relevance)
_8K_ITEM_MAP: list[tuple[str, str]] = [
    ("1.01", "Material Agreement"),
    ("2.01", "Deal Completion"),
    ("1.02", "Contract Termination"),
    ("5.07", "Shareholder Vote"),
    ("5.01", "Change of Control"),
    ("2.05", "Restructuring Costs"),
    ("7.01", "Reg FD Disclosure"),
    ("8.01", "Other Events"),
    ("2.02", "Financial Results"),
    ("5.02", "Officer Change"),
    ("5.03", "Charter Amendment"),
]


def classify_filing(
    form_type: str,
    text_content: str = "",
    edgar_description: str = "",
) -> str:
    """Return a short human-readable description for an SEC filing.

    For 8-K filings, scans the text for Item numbers to determine subject.
    For all other types, uses the static FILING_TYPE_DESCRIPTIONS map.
    """
    if form_type not in ("8-K", "8-K/A"):
        return FILING_TYPE_DESCRIPTIONS.get(form_type, form_type)

    # 8-K: scan text content for Item numbers
    if text_content:
        header = text_content[:3000].upper()
        for item_num, label in _8K_ITEM_MAP:
            pattern = f"ITEM\\s*{re.escape(item_num)}"
            if re.search(pattern, header):
                return label

    # Fallback: check EDGAR description field
    if edgar_description:
        desc_upper = edgar_description.upper()
        if "MERGER" in desc_upper or "ACQUISITION" in desc_upper:
            return "Material Agreement"
        if "RESULT" in desc_upper or "EARNING" in desc_upper:
            return "Financial Results"

    return "Current Report"


# ---------------------------------------------------------------------------
# HTTP layer
# ---------------------------------------------------------------------------

_session: requests.Session | None = None


def _get_session() -> requests.Session:
    """Create a reusable requests.Session for SEC EDGAR with correct headers."""
    global _session
    if _session is None:
        _session = requests.Session()
        _session.headers.update({
            "User-Agent": SEC_USER_AGENT,
            "Accept-Encoding": "gzip, deflate",
            "Accept": "application/json, text/html, text/plain, */*",
        })
    return _session


def _sec_get_bytes(url: str, timeout: int = 30) -> tuple[str, str]:
    """GET a URL from SEC EDGAR, returning the response body as decoded text.

    Handles the gzip decompression bug: SEC sometimes sends gzip content
    without the Content-Encoding header.

    Returns (text_content, final_url).
    Raises Exception on network/HTTP errors.
    """
    session = _get_session()

    # Set Host header to match the domain (SEC requirement)
    parsed = urlparse(url)
    session.headers["Host"] = parsed.netloc

    try:
        resp = session.get(url, timeout=timeout)
        resp.raise_for_status()
    except requests.exceptions.HTTPError as e:
        code = e.response.status_code if e.response else "unknown"
        if code == 404:
            raise Exception("Not found on SEC EDGAR (HTTP 404)")
        elif code == 403:
            raise Exception("SEC EDGAR access denied (HTTP 403). Check User-Agent header.")
        elif code == 429:
            raise Exception("SEC rate limit hit (HTTP 429). Wait and retry.")
        raise Exception(f"SEC EDGAR HTTP {code}")
    except requests.exceptions.ConnectionError:
        raise Exception("Cannot connect to SEC EDGAR — check your internet connection")
    except requests.exceptions.Timeout:
        raise Exception(f"SEC EDGAR request timed out after {timeout}s")

    # Get the raw bytes
    raw = resp.content

    # Check for gzip magic bytes: 0x1f 0x8b
    if len(raw) >= 2 and raw[0] == 0x1F and raw[1] == 0x8B:
        try:
            raw = gzip.decompress(raw)
        except Exception as e:
            raise Exception(f"Failed to decompress gzip response: {e}")

    # Decode to text (UTF-8 first, fall back to latin-1)
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        text = raw.decode("latin-1")

    return text, resp.url


def _sec_get_json(url: str, timeout: int = 30) -> dict:
    """GET a URL from SEC EDGAR and parse as JSON, with gzip fallback."""
    text, _ = _sec_get_bytes(url, timeout)
    try:
        return json.loads(text)
    except json.JSONDecodeError as e:
        raise Exception(f"SEC returned invalid JSON: {e}")


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


def fetch_sec_filings_for_deal(
    deal_id: int,
    target_cik: str,
    target_ticker: str,
    existing_accessions: set[str],
) -> tuple[FetchResult, list[dict]]:
    """Fetch all M&A-relevant SEC filings for a deal.

    Returns (FetchResult, list of dicts ready for DB insertion).
    Each dict has the fields needed for a ResearchItem.
    """
    result = FetchResult()
    items_to_insert: list[dict] = []

    if not target_cik:
        result.errors.append("No CIK available. Edit the deal and add a CIK.")
        return result, items_to_insert

    # Step 1: Get filing metadata from EDGAR submissions API
    try:
        filings = _fetch_filing_list(target_cik)
    except Exception as e:
        logger.error("Failed to fetch filing list for CIK %s: %s", target_cik, e)
        result.errors.append(str(e))
        return result, items_to_insert

    if not filings:
        result.errors.append("No M&A-related filings found for this CIK.")
        return result, items_to_insert

    logger.info(
        "Found %d M&A filings for CIK %s (%s), fetching text...",
        len(filings), target_cik, target_ticker,
    )

    cik_raw = str(target_cik).lstrip("0") or "0"

    # Step 2: Fetch each filing's full document text
    for filing in filings:
        accession = filing.accession_number
        if accession in existing_accessions:
            result.skipped += 1
            continue

        time.sleep(SEC_RATE_DELAY)

        text_content = ""
        try:
            if filing.document_url:
                text_content = _fetch_filing_text(filing.document_url)
        except Exception as e:
            err_msg = f"Error fetching {filing.form_type} ({filing.filing_date}): {e}"
            result.errors.append(err_msg)
            logger.warning(err_msg)
            text_content = f"[Error fetching document text: {e}]"

        title = f"{target_ticker or 'FILING'} - {filing.form_type} ({filing.filing_date})"
        if filing.description:
            title += f" - {filing.description}"

        filing_desc = classify_filing(
            filing.form_type, text_content, filing.description,
        )

        items_to_insert.append({
            "deal_id": deal_id,
            "title": title,
            "research_type": "SEC filing",
            "url": filing.document_url,
            "text_content": text_content,
            "filing_type": filing.form_type,
            "accession_number": accession,
            "date_published": filing.filing_date or None,
            "source_name": "SEC EDGAR",
            "filing_description": filing_desc,
        })
        existing_accessions.add(accession)
        result.fetched += 1

    # Step 3: Scan parent filings for exhibit documents
    exhibit_errors: list[str] = []
    for filing in filings:
        if filing.form_type not in PARENT_TYPES_FOR_EXHIBITS:
            continue
        if not filing.index_url:
            continue

        time.sleep(SEC_RATE_DELAY)

        try:
            exhibits = _fetch_exhibit_documents(
                filing.index_url, cik_raw, filing.accession_number,
            )
        except Exception as e:
            exhibit_errors.append(
                f"Index scan failed for {filing.form_type} ({filing.filing_date}): {e}",
            )
            continue

        for exhibit in exhibits:
            exhibit_accession = (
                f"{filing.accession_number}:{exhibit.exhibit_type}:{exhibit.filename}"
            )
            exhibit_accession_short = f"{filing.accession_number}:{exhibit.exhibit_type}"

            if (exhibit_accession in existing_accessions
                    or exhibit_accession_short in existing_accessions):
                result.skipped += 1
                continue

            time.sleep(SEC_RATE_DELAY)

            ex_text = ""
            try:
                if exhibit.doc_url:
                    ex_text = _fetch_filing_text(exhibit.doc_url)
            except Exception as e:
                ex_text = f"[Error fetching exhibit: {e}]"

            ex_title = (
                f"{target_ticker or 'FILING'} - {exhibit.exhibit_type} "
                f"({filing.filing_date}) - {exhibit.description}"
            )
            ex_desc = classify_filing(
                exhibit.exhibit_type, ex_text, exhibit.description,
            )

            items_to_insert.append({
                "deal_id": deal_id,
                "title": ex_title,
                "research_type": "SEC filing",
                "url": exhibit.doc_url,
                "text_content": ex_text,
                "filing_type": exhibit.exhibit_type,
                "accession_number": exhibit_accession,
                "date_published": filing.filing_date or None,
                "source_name": "SEC EDGAR",
                "filing_description": ex_desc,
            })
            existing_accessions.add(exhibit_accession)
            existing_accessions.add(exhibit_accession_short)
            result.fetched += 1

    # Surface exhibit scanning errors (capped)
    for err in exhibit_errors[:3]:
        result.errors.append(err)

    logger.info(
        "SEC fetch complete for CIK %s: fetched=%d, skipped=%d, errors=%d",
        target_cik, result.fetched, result.skipped, len(result.errors),
    )

    return result, items_to_insert


# ---------------------------------------------------------------------------
# Filing List
# ---------------------------------------------------------------------------


def _fetch_filing_list(cik: str, limit: int = 200) -> list[FilingMetadata]:
    """Fetch list of M&A-relevant filings from SEC EDGAR submissions API."""
    cik_padded = str(cik).zfill(10)
    url = f"https://data.sec.gov/submissions/CIK{cik_padded}.json"

    logger.debug("Fetching submission index: %s", url)
    data = _sec_get_json(url, timeout=20)

    recent = data.get("filings", {}).get("recent", {})
    if not recent:
        return []

    forms = recent.get("form", [])
    dates = recent.get("filingDate", [])
    accessions = recent.get("accessionNumber", [])
    primary_docs = recent.get("primaryDocument", [])
    descriptions = recent.get("primaryDocDescription", [])

    filings: list[FilingMetadata] = []
    cik_raw = str(cik).lstrip("0") or "0"

    for i in range(min(len(forms), limit)):
        form_type = forms[i] if i < len(forms) else ""
        if form_type not in MA_FILING_TYPES:
            continue

        accession = accessions[i] if i < len(accessions) else ""
        accession_clean = accession.replace("-", "")
        primary_doc = primary_docs[i] if i < len(primary_docs) else ""
        filing_date = dates[i] if i < len(dates) else ""
        description = descriptions[i] if i < len(descriptions) else ""

        doc_url = ""
        if accession_clean and primary_doc:
            doc_url = (
                f"https://www.sec.gov/Archives/edgar/data/"
                f"{cik_raw}/{accession_clean}/{primary_doc}"
            )

        filings.append(FilingMetadata(
            form_type=form_type,
            filing_date=filing_date,
            accession_number=accession,
            primary_document=primary_doc,
            description=description,
            document_url=doc_url,
            index_url=f"https://www.sec.gov/Archives/edgar/data/{cik_raw}/{accession_clean}/",
        ))

    return filings


# ---------------------------------------------------------------------------
# Filing Text
# ---------------------------------------------------------------------------


def _fetch_filing_text(doc_url: str) -> str:
    """Fetch the full text of a filing document from SEC EDGAR.

    Raises on network errors — callers should handle exceptions.
    """
    if not doc_url:
        return ""

    content, _ = _sec_get_bytes(doc_url, timeout=60)

    if _looks_like_html(content):
        return extract_text_from_sec_html(content)

    return content


def _looks_like_html(content: str) -> bool:
    """Check if content appears to be HTML."""
    first_500 = content[:500].lower()
    return "<html" in first_500 or "<doc" in first_500 or "<!doctype" in first_500


# ---------------------------------------------------------------------------
# Exhibit Documents
# ---------------------------------------------------------------------------

# Filename patterns that identify exhibit types
_EXHIBIT_FILENAME_PATTERNS: list[tuple[re.Pattern, str]] = [
    (re.compile(r"ex[\-_]?2[\-_.]1", re.IGNORECASE), "EX-2.1"),
    (re.compile(r"exhibit[\-_]?2[\-_.]1", re.IGNORECASE), "EX-2.1"),
    (re.compile(r"dex2[\-_.]?1", re.IGNORECASE), "EX-2.1"),
    (re.compile(r"mergeragree", re.IGNORECASE), "EX-2.1"),
    (re.compile(r"ex[\-_]?2\.htm", re.IGNORECASE), "EX-2.1"),
    (re.compile(r"ex[\-_]?10[\-_.]1", re.IGNORECASE), "EX-10.1"),
    (re.compile(r"dex10[\-_.]?1", re.IGNORECASE), "EX-10.1"),
    (re.compile(r"ex[\-_]?99[\-_.]1", re.IGNORECASE), "EX-99.1"),
    (re.compile(r"dex99[\-_.]?1", re.IGNORECASE), "EX-99.1"),
    (re.compile(r"exhibit[\-_]?99[\-_.]1", re.IGNORECASE), "EX-99.1"),
    (re.compile(r"pressrelease", re.IGNORECASE), "EX-99.1"),
]


def _fetch_exhibit_documents(
    index_url: str,
    cik_raw: str,
    accession: str = "",
) -> list[ExhibitDocument]:
    """Find exhibit documents within a filing. Uses two approaches for reliability."""
    base = index_url.rstrip("/")

    # Approach 1: Parse the -index.htm structured HTML page
    exhibits = _fetch_exhibits_from_index_htm(base, accession)
    if exhibits:
        return exhibits

    # Approach 2: Parse index.json with filename pattern matching
    exhibits = _fetch_exhibits_from_index_json(base)
    if exhibits:
        return exhibits

    return []


def _fetch_exhibits_from_index_htm(
    base: str,
    accession: str,
) -> list[ExhibitDocument]:
    """Parse the -index.htm filing page for exhibit documents."""
    accession_clean = base.split("/")[-1]
    if accession:
        acc_dashed = accession
    elif len(accession_clean) == 18:
        acc_dashed = (
            f"{accession_clean[:10]}-{accession_clean[10:12]}-{accession_clean[12:]}"
        )
    else:
        acc_dashed = accession_clean

    index_htm_url = f"{base}/{acc_dashed}-index.htm"

    try:
        html_content, _ = _sec_get_bytes(index_htm_url, timeout=20)
        soup = BeautifulSoup(html_content, "html.parser")
    except Exception as e:
        logger.debug("Could not parse index HTM at %s: %s", index_htm_url, e)
        return []

    tables = soup.find_all("table", class_="tableFile")
    if not tables:
        for t in soup.find_all("table"):
            headers = [th.get_text(strip=True).upper() for th in t.find_all("th")]
            if "TYPE" in headers:
                tables.append(t)

    exhibits: list[ExhibitDocument] = []
    for table in tables:
        headers = [th.get_text(strip=True).upper() for th in table.find_all("th")]
        type_col = next((i for i, h in enumerate(headers) if h == "TYPE"), 3)
        desc_col = next((i for i, h in enumerate(headers) if h == "DESCRIPTION"), 1)
        doc_col = next((i for i, h in enumerate(headers) if h == "DOCUMENT"), 2)

        for row in table.find_all("tr"):
            cells = row.find_all("td")
            if len(cells) <= max(type_col, desc_col, doc_col):
                continue

            type_text = re.sub(r"\s+", "", cells[type_col].get_text(strip=True).upper())

            matched_type: str | None = None
            for exhibit_type in MA_EXHIBIT_TYPES:
                normalized = re.sub(r"\s+", "", exhibit_type)
                if type_text == normalized:
                    matched_type = exhibit_type
                    break
                if re.sub(r"[\-.]", "", type_text) == re.sub(r"[\-.]", "", normalized):
                    matched_type = exhibit_type
                    break

            if not matched_type:
                continue

            description_text = (
                cells[desc_col].get_text(strip=True)
                if desc_col < len(cells) else ""
            )
            doc_cell = cells[doc_col] if doc_col < len(cells) else None
            doc_link = doc_cell.find("a") if doc_cell else None
            if not doc_link:
                continue

            href = doc_link.get("href", "")
            if href.startswith("/"):
                doc_url = "https://www.sec.gov" + href
            elif href.startswith("http"):
                doc_url = href
            else:
                doc_url = base + "/" + href

            filename = href.split("/")[-1]
            exhibits.append(ExhibitDocument(
                exhibit_type=matched_type,
                filename=filename,
                doc_url=doc_url,
                description=description_text or matched_type,
            ))

    return exhibits


def _fetch_exhibits_from_index_json(base: str) -> list[ExhibitDocument]:
    """Fallback: parse the filing directory's index.json."""
    json_url = base + "/index.json"

    try:
        data = _sec_get_json(json_url, timeout=15)
    except Exception as e:
        logger.debug("Could not fetch index JSON at %s: %s", json_url, e)
        return []

    items = data.get("directory", {}).get("item", [])
    if not items:
        return []

    exhibits: list[ExhibitDocument] = []
    for item in items:
        filename = item.get("name", "")
        if not filename:
            continue

        lower = filename.lower()
        if not any(lower.endswith(ext) for ext in (".htm", ".html", ".txt", ".xml")):
            continue

        matched_type: str | None = None
        for pattern, ex_type in _EXHIBIT_FILENAME_PATTERNS:
            if pattern.search(filename):
                matched_type = ex_type
                break

        if not matched_type:
            continue

        exhibits.append(ExhibitDocument(
            exhibit_type=matched_type,
            filename=filename,
            doc_url=base + "/" + filename,
            description=matched_type,
        ))

    return exhibits


# ---------------------------------------------------------------------------
# HTML Text Extraction (optimised for SEC filings)
# ---------------------------------------------------------------------------


def extract_text_from_sec_html(html_content: str) -> str:
    """Extract readable text from SEC EDGAR HTML filings.

    SEC filings contain complex HTML with inline XBRL tags,
    nested tables, style/script blocks, etc.
    Returns clean text preserving structure.
    """
    try:
        soup = BeautifulSoup(html_content, "html.parser")
    except Exception as e:
        logger.warning("HTML parsing failed, falling back to regex strip: %s", e)
        text = re.sub(r"<[^>]+>", " ", html_content)
        return re.sub(r"\s+", " ", text).strip()

    # Remove noise elements
    for tag in soup.find_all(["script", "style", "noscript", "head", "meta", "link"]):
        tag.decompose()

    # Remove HTML comments
    for comment in soup.find_all(string=lambda t: isinstance(t, Comment)):
        comment.extract()

    # Walk the tree and build text lines
    lines: list[str] = []
    _walk_element(soup, lines)

    text = "\n".join(lines)

    # Clean up whitespace
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r" *\n *", "\n", text)
    text = re.sub(r"\n{4,}", "\n\n\n", text)
    text = text.strip()

    # Remove common SEC header boilerplate
    for pat in [
        r"^CONFORMED SUBMISSION TYPE.*?\n",
        r"^FILED AS OF DATE.*?\n",
        r"^DATE AS OF CHANGE.*?\n",
        r"^FILER:.*?\n",
        r"^COMPANY CONFORMED NAME.*?\n",
    ]:
        text = re.sub(pat, "", text, flags=re.MULTILINE)

    return text


def _walk_element(element: object, lines: list[str], depth: int = 0) -> None:
    """Recursively walk a BeautifulSoup element tree, building text lines."""
    if isinstance(element, NavigableString):
        text = str(element).strip()
        if text:
            lines.append(text)
        return

    if not isinstance(element, Tag):
        return

    tag_name = element.name or ""

    # Skip hidden elements
    style = element.get("style", "")
    if "display:none" in style.replace(" ", "").lower():
        return

    block_tags = {
        "p", "div", "br", "hr", "li", "dt", "dd",
        "h1", "h2", "h3", "h4", "h5", "h6",
        "tr", "thead", "tbody", "tfoot",
        "section", "article", "blockquote", "pre",
    }

    is_block = tag_name in block_tags

    if is_block and lines and lines[-1] != "":
        lines.append("")

    # Table rows: join cells with separator
    if tag_name == "tr":
        row_parts: list[str] = []
        for child in element.children:
            if isinstance(child, Tag) and child.name in ("td", "th"):
                cell_text = child.get_text(separator=" ", strip=True)
                row_parts.append(cell_text)
        if row_parts:
            lines.append("  |  ".join(row_parts))
        return

    if tag_name in ("td", "th"):
        cell_text = element.get_text(separator=" ", strip=True)
        if cell_text:
            lines.append(cell_text + "\t")
        return

    # Headings
    if tag_name in ("h1", "h2", "h3", "h4", "h5", "h6"):
        heading_text = element.get_text(separator=" ", strip=True)
        if heading_text:
            lines.append("")
            lines.append(heading_text.upper() if tag_name in ("h1", "h2") else heading_text)
            lines.append("")
        return

    if tag_name == "br":
        lines.append("")
        return

    if tag_name == "hr":
        lines.append("")
        lines.append("-" * 60)
        lines.append("")
        return

    # Recurse into children
    for child in element.children:
        _walk_element(child, lines, depth + 1)

    if is_block and lines and lines[-1] != "":
        lines.append("")
