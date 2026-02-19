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
  const d = new Date(value);
  if (isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatDateShort(value: string | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

/** Days from today to a date string. Negative = past. */
export function daysUntil(dateStr: string | null | undefined): number | null {
  if (!dateStr) return null;
  const target = new Date(dateStr);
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

/** Status badge colour. */
export function statusColor(status: string): string {
  switch (status.toLowerCase()) {
    case "active":
      return "var(--green)";
    case "closed":
    case "approved":
    case "cleared":
      return "var(--blue)";
    case "terminated":
    case "blocked":
      return "var(--red)";
    case "pending":
    case "pre_filing":
    case "phase_1":
      return "var(--yellow)";
    case "phase_2":
      return "var(--orange)";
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
