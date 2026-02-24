/** Formatting utilities for the dashboard. */

export function formatNumber(
  value: number | null | undefined,
  decimals = 2,
): string {
  if (value == null) return "—";
  return value.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatPct(value: number | null | undefined): string {
  if (value == null) return "—";
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

export function formatInt(value: number | null | undefined): string {
  if (value == null) return "—";
  return Math.round(value).toLocaleString("en-US");
}

export function formatCurrency(
  value: number | null | undefined,
  currency = "EUR",
  decimals = 0,
): string {
  if (value == null) return "—";
  return value.toLocaleString("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value + (value.length === 10 ? "T00:00:00" : ""));
  if (isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-US", {
    month: "2-digit",
    day: "2-digit",
    year: "numeric",
  });
}

export function formatDateShort(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value + (value.length === 10 ? "T00:00:00" : ""));
  if (isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-US", { month: "short", day: "2-digit" });
}

/** Days from today to a date string. Negative = past. */
export function daysUntil(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  // Append T00:00:00 to bare YYYY-MM-DD so it parses as local time, not UTC
  const raw = dateStr.length === 10 ? dateStr + "T00:00:00" : dateStr;
  const target = new Date(raw);
  if (isNaN(target.getTime())) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - now.getTime()) / 86_400_000);
}

/** Colour-code a spread percentage: green for positive, red for negative. */
export function spreadColor(value: number | null | undefined): string {
  if (value == null) return "var(--text-muted)";
  if (value > 0) return "var(--green)";
  if (value < 0) return "var(--red)";
  return "var(--text-primary)";
}

/** Region badge colour. */
export function regionColor(region: string | null | undefined): string {
  switch ((region || "").toUpperCase()) {
    case "NA":
      return "#3b7dd8"; // blue
    case "EU":
      return "#2ea86f"; // green
    case "APAC":
      return "#e8760b"; // orange
    case "LATAM":
      return "#8b5cf6"; // purple
    case "MEA":
      return "#c99a2e"; // gold
    default:
      return "var(--text-muted)";
  }
}

/** Status / event-type badge colour. */
export function statusColor(status: string): string {
  switch (status.toLowerCase()) {
    // Deal statuses
    case "active":
      return "var(--green)";
    case "closed":
      return "var(--blue)";
    case "terminated":
    case "blocked":
      return "var(--red)";
    case "pending":
    case "pre_filing":
    case "phase_1":
    case "filed":
      return "var(--yellow)";
    case "phase_2":
      return "var(--orange)";
    case "completed":
    case "approved":
    case "approved_with_remedies":
    case "cleared":
      return "var(--green)";
    case "withdrawn":
      return "var(--text-muted)";
    // Calendar event types (matches grid badge colors)
    case "regulatory":
    case "regulatory_filing":
    case "regulatory_deadline":
    case "regulatory_decision":
      return "#e8760b";
    case "regulatory_deadline_past":
      return "var(--text-muted)";
    case "deadline":
      return "#d44040";
    case "filing":
      return "#3b7dd8";
    case "shareholder":
    case "shareholder_vote":
    case "vote":
      return "#2ea86f";
    case "closing":
    case "expected_close":
      return "#1b9e5e";
    case "court":
    case "hearing":
      return "#8b5cf6";
    case "earnings":
      return "#c99a2e";
    case "announcement":
      return "#4a8fe7";
    default:
      return "var(--text-muted)";
  }
}

/** Capitalise and de-underscore a status string. */
export function humanize(str: string): string {
  return str
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Regulatory authority badge colour. */
export function authorityColor(authority: string): string {
  switch (authority) {
    case "FTC/DOJ":
      return "#3b7dd8";   // blue
    case "EC":
      return "#2ea86f";   // green
    case "CMA":
      return "#e8760b";   // orange
    case "ACCC":
      return "#c99a2e";   // gold
    case "JFTC":
      return "#dc2626";   // red
    case "SAMR":
      return "#d44040";   // crimson
    case "Competition Bureau":
      return "#8b5cf6";   // purple
    case "CADE":
      return "#0d9488";   // teal
    case "KFTC":
      return "#6366f1";   // indigo
    default:
      return "var(--text-muted)";
  }
}


/* ── Inline date editing helpers ─────────────────────────────── */

/** Auto-format a date string as the user types (MM/DD/YYYY). */
export function autoFormatDate(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/** Convert display format MM/DD/YYYY to ISO YYYY-MM-DD. */
export function displayToIso(display: string): string | null {
  if (!display.trim()) return null;
  const m = display.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const [, mm, dd, yyyy] = m;
  const mo = parseInt(mm, 10);
  const dy = parseInt(dd, 10);
  if (mo < 1 || mo > 12 || dy < 1 || dy > 31) return null;
  return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
}

/** Convert ISO YYYY-MM-DD to display format MM/DD/YYYY. */
export function isoToDisplay(iso: string | null | undefined): string {
  if (!iso) return "";
  const p = iso.slice(0, 10).split("-");
  if (p.length !== 3) return iso;
  return `${p[1]}/${p[2]}/${p[0]}`;
}

/**
 * Select the MM, DD, or YYYY segment of a date text input
 * based on cursor position.  Format: MM/DD/YYYY
 *   positions 0–2 → month, 3–5 → day, 6–10 → year
 */
export function selectDateSegment(input: HTMLInputElement): void {
  const pos = input.selectionStart ?? 0;
  let start: number, end: number;
  if (pos <= 2) {
    start = 0; end = 2;
  } else if (pos <= 5) {
    start = 3; end = 5;
  } else {
    start = 6; end = 10;
  }
  // Use requestAnimationFrame so selection happens after React's re-render
  requestAnimationFrame(() => input.setSelectionRange(start, end));
}
