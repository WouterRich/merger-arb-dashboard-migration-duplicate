"""Regulatory deadline computation engine.

Provides jurisdiction presets (authority → phases → statutory periods)
and computes deadline dates from a phase start date.  Working-day
calculations exclude weekends (Sat/Sun).  Public holidays are *not*
included — this gives ~95 % accuracy for EC/CMA deadlines and avoids
a maintenance burden of annual holiday calendar updates.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta

from app.core.logging import logger


# ── Data structures ─────────────────────────────────────────────────


@dataclass(frozen=True)
class PhasePreset:
    """Defines a single phase within a jurisdiction."""

    key: str            # machine key: "initial", "phase_2", …
    label: str          # display label: "Initial Period (30 days)"
    days: int | None    # statutory period length (None = indefinite)
    working_days: bool  # True → count only Mon-Fri; False → calendar days
    terminal: bool      # True → no further phases after this one


@dataclass(frozen=True)
class JurisdictionPreset:
    """Defines a regulatory authority with its phase progression."""

    authority: str       # short code: "FTC/DOJ", "EC", "CMA", …
    jurisdiction: str    # country/region: "United States", "European Union", …
    phases: list[PhasePreset]
    description: str     # brief explanation shown in the UI


# ── Jurisdiction definitions ────────────────────────────────────────

PRESETS: list[JurisdictionPreset] = [
    JurisdictionPreset(
        authority="FTC/DOJ",
        jurisdiction="United States",
        description="Hart-Scott-Rodino Act — Federal Trade Commission / Department of Justice",
        phases=[
            PhasePreset("pre_filing", "Pre-Filing", None, False, False),
            PhasePreset("initial", "Initial Period (30 days)", 30, False, False),
            PhasePreset("pull_refile", "Pull & Refile (30 days)", 30, False, False),
            PhasePreset("second_request", "Second Request (indefinite)", None, False, False),
            PhasePreset("early_termination", "Early Termination", None, False, True),
            PhasePreset("cleared", "Cleared", None, False, True),
            PhasePreset("blocked", "Blocked / Challenged", None, False, True),
        ],
    ),
    JurisdictionPreset(
        authority="EC",
        jurisdiction="European Union",
        description="EU Merger Regulation — European Commission DG Competition",
        phases=[
            PhasePreset("pre_notification", "Pre-Notification", None, False, False),
            PhasePreset("phase_1", "Phase I (25 working days)", 25, True, False),
            PhasePreset("phase_1_ext", "Phase I Extended (+10 wd)", 35, True, False),
            PhasePreset("phase_2", "Phase II (90 working days)", 90, True, False),
            PhasePreset("phase_2_ext_15", "Phase II Extended +15 wd", 105, True, False),
            PhasePreset("phase_2_ext_20", "Phase II Extended +20 wd", 110, True, False),
            PhasePreset("cleared", "Cleared", None, False, True),
            PhasePreset("cleared_remedies", "Cleared with Remedies", None, False, True),
            PhasePreset("blocked", "Blocked", None, False, True),
            PhasePreset("withdrawn", "Withdrawn", None, False, True),
        ],
    ),
    JurisdictionPreset(
        authority="CMA",
        jurisdiction="United Kingdom",
        description="Competition and Markets Authority",
        phases=[
            PhasePreset("pre_notification", "Pre-Notification", None, False, False),
            PhasePreset("phase_1", "Phase 1 (40 working days)", 40, True, False),
            PhasePreset("phase_2", "Phase 2 (24 weeks / 120 wd)", 120, True, False),
            PhasePreset("phase_2_ext", "Phase 2 Extended (+8 weeks)", 160, True, False),
            PhasePreset("cleared", "Cleared", None, False, True),
            PhasePreset("cleared_remedies", "Cleared with UILs", None, False, True),
            PhasePreset("blocked", "Blocked", None, False, True),
        ],
    ),
    JurisdictionPreset(
        authority="ACCC",
        jurisdiction="Australia",
        description="Australian Competition and Consumer Commission",
        phases=[
            PhasePreset("pre_assessment", "Pre-Assessment", None, False, False),
            PhasePreset("phase_1", "Phase 1 — Preliminary (≈6 weeks)", 42, False, False),
            PhasePreset("phase_2", "Phase 2 — Public Review (≈12 weeks)", 84, False, False),
            PhasePreset("soi", "Statement of Issues", None, False, False),
            PhasePreset("cleared", "Cleared — Not Opposed", None, False, True),
            PhasePreset("opposed", "Opposed", None, False, True),
        ],
    ),
    JurisdictionPreset(
        authority="JFTC",
        jurisdiction="Japan",
        description="Japan Fair Trade Commission",
        phases=[
            PhasePreset("pre_notification", "Pre-Notification Consultation", None, False, False),
            PhasePreset("phase_1", "Phase I (30 days)", 30, False, False),
            PhasePreset("phase_2", "Phase II (90 days)", 90, False, False),
            PhasePreset("cleared", "Cleared", None, False, True),
            PhasePreset("cease_desist", "Cease & Desist Order", None, False, True),
        ],
    ),
    JurisdictionPreset(
        authority="SAMR",
        jurisdiction="China",
        description="State Administration for Market Regulation",
        phases=[
            PhasePreset("pre_notification", "Pre-Notification", None, False, False),
            PhasePreset("phase_1", "Phase I (30 days)", 30, False, False),
            PhasePreset("phase_2", "Phase II (90 days)", 90, False, False),
            PhasePreset("phase_3", "Phase III (60 days)", 60, False, False),
            PhasePreset("cleared", "Cleared", None, False, True),
            PhasePreset("cleared_remedies", "Cleared with Conditions", None, False, True),
            PhasePreset("blocked", "Blocked", None, False, True),
        ],
    ),
    JurisdictionPreset(
        authority="Competition Bureau",
        jurisdiction="Canada",
        description="Competition Bureau Canada",
        phases=[
            PhasePreset("pre_notification", "Pre-Notification", None, False, False),
            PhasePreset("initial", "Initial Waiting Period (30 days)", 30, False, False),
            PhasePreset("sir", "Supplementary Information Request (indefinite)", None, False, False),
            PhasePreset("cleared", "Cleared — No Action", None, False, True),
            PhasePreset("consent_agreement", "Consent Agreement", None, False, True),
            PhasePreset("challenged", "Challenged at Tribunal", None, False, True),
        ],
    ),
    JurisdictionPreset(
        authority="CADE",
        jurisdiction="Brazil",
        description="Conselho Administrativo de Defesa Econômica",
        phases=[
            PhasePreset("pre_notification", "Pre-Notification", None, False, False),
            PhasePreset("fast_track", "Fast-Track (30 days)", 30, False, False),
            PhasePreset("ordinary", "Ordinary Procedure (330 days)", 330, False, False),
            PhasePreset("cleared", "Cleared", None, False, True),
            PhasePreset("cleared_remedies", "Cleared with Remedies", None, False, True),
            PhasePreset("blocked", "Blocked", None, False, True),
        ],
    ),
    JurisdictionPreset(
        authority="KFTC",
        jurisdiction="South Korea",
        description="Korea Fair Trade Commission",
        phases=[
            PhasePreset("pre_notification", "Pre-Notification", None, False, False),
            PhasePreset("phase_1", "Phase I (30 days)", 30, False, False),
            PhasePreset("phase_2", "Phase II (90 days)", 90, False, False),
            PhasePreset("phase_2_ext", "Phase II Extended (+60 days)", 150, False, False),
            PhasePreset("cleared", "Cleared", None, False, True),
            PhasePreset("corrective_order", "Corrective Order", None, False, True),
        ],
    ),
    JurisdictionPreset(
        authority="Other",
        jurisdiction="Other",
        description="Manual jurisdiction — set your own deadlines",
        phases=[
            PhasePreset("pre_filing", "Pre-Filing", None, False, False),
            PhasePreset("under_review", "Under Review", None, False, False),
            PhasePreset("phase_2", "Extended / Phase 2 Review", None, False, False),
            PhasePreset("cleared", "Cleared / Approved", None, False, True),
            PhasePreset("cleared_remedies", "Cleared with Conditions", None, False, True),
            PhasePreset("blocked", "Blocked / Rejected", None, False, True),
            PhasePreset("withdrawn", "Withdrawn", None, False, True),
        ],
    ),
]

# Lookup maps for fast access
_PRESET_BY_AUTHORITY: dict[str, JurisdictionPreset] = {
    p.authority: p for p in PRESETS
}

_PHASE_BY_KEY: dict[tuple[str, str], PhasePreset] = {
    (p.authority, ph.key): ph for p in PRESETS for ph in p.phases
}


# ── Public API ──────────────────────────────────────────────────────


def get_all_presets() -> list[JurisdictionPreset]:
    """Return all jurisdiction presets."""
    return PRESETS


def get_preset(authority: str) -> JurisdictionPreset | None:
    """Return the preset for a given authority code."""
    return _PRESET_BY_AUTHORITY.get(authority)


def get_phase(authority: str, phase_key: str) -> PhasePreset | None:
    """Return the phase preset for a given authority + phase key."""
    return _PHASE_BY_KEY.get((authority, phase_key))


def compute_deadline(
    authority: str,
    phase_key: str,
    start_date: date,
) -> date | None:
    """Compute the statutory deadline for a phase.

    Returns None if the phase has no fixed period (indefinite/terminal).
    """
    phase = get_phase(authority, phase_key)
    if not phase or phase.days is None:
        return None

    if phase.working_days:
        return _add_working_days(start_date, phase.days)

    return start_date + timedelta(days=phase.days)


def is_terminal_phase(authority: str, phase_key: str) -> bool:
    """Check if a phase is terminal (cleared, blocked, etc.)."""
    phase = get_phase(authority, phase_key)
    return phase.terminal if phase else False


def derive_status(authority: str, phase_key: str) -> str:
    """Derive the filing status from the current phase.

    Returns: "pre_filing" | "filed" | "completed"
    """
    phase = get_phase(authority, phase_key)
    if not phase:
        return "filed"

    if phase.key.startswith("pre_"):
        return "pre_filing"
    if phase.terminal:
        return "completed"
    return "filed"


def derive_outcome(authority: str, phase_key: str) -> str:
    """Derive the outcome from a terminal phase.

    Returns: "pending" | "approved" | "approved_with_remedies" |
             "blocked" | "withdrawn"
    """
    phase = get_phase(authority, phase_key)
    if not phase or not phase.terminal:
        return "pending"

    key = phase.key.lower()
    if "blocked" in key or "opposed" in key or "challenged" in key or "cease" in key or "corrective" in key:
        return "blocked"
    if "withdrawn" in key:
        return "withdrawn"
    if "remedies" in key or "consent" in key or "conditions" in key or "uil" in key:
        return "approved_with_remedies"
    # cleared, early_termination, etc.
    return "approved"


# ── Working-day arithmetic ──────────────────────────────────────────


def _add_working_days(start: date, days: int) -> date:
    """Add *days* working days (Mon-Fri) to *start*.

    The start date itself is counted as day 0 (review begins the next
    working day).  This matches EU/CMA convention.
    """
    current = start
    added = 0
    while added < days:
        current += timedelta(days=1)
        if current.weekday() < 5:  # Mon=0 … Fri=4
            added += 1
    return current


def count_working_days(start: date, end: date) -> int:
    """Count working days between two dates (exclusive of start)."""
    if end <= start:
        return 0
    current = start
    count = 0
    while current < end:
        current += timedelta(days=1)
        if current.weekday() < 5:
            count += 1
    return count


# ── Logging on import ───────────────────────────────────────────────

logger.debug(
    "Loaded %d jurisdiction presets (%d total phases)",
    len(PRESETS),
    sum(len(p.phases) for p in PRESETS),
)
