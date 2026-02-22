import { useMemo, useRef, useState } from "react";
import type { JurisdictionPreset, PhaseHistoryEntry, RegulatoryFiling } from "../../types";
import { authorityColor, daysUntil, humanize, formatDate } from "../../utils/format";

/* ── Helpers ───────────────────────────────────────────────────── */

function parseHistory(raw: string | null): PhaseHistoryEntry[] {
  if (!raw) return [];
  try {
    return JSON.parse(raw) as PhaseHistoryEntry[];
  } catch {
    return [];
  }
}

function toMs(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const t = new Date(dateStr + "T00:00:00").getTime();
  return isNaN(t) ? null : t;
}

function msToDateStr(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function msToFullDate(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

const DAY_MS = 86_400_000;

/* ── Tooltip state ─────────────────────────────────────────────── */

interface TooltipData {
  x: number;
  y: number;
  phase: string;
  startDate: string | null;
  endDate: string | null;
  deadline: string | null;
  isCurrent: boolean;
  authority: string;
  daysLeft: number | null;
}

/* ── Date axis ticks ───────────────────────────────────────────── */

interface Tick {
  pct: number;
  label: string;
  major: boolean;
}

function computeTicks(rangeStart: number, rangeEnd: number): Tick[] {
  const range = rangeEnd - rangeStart;
  const totalDays = range / DAY_MS;
  const ticks: Tick[] = [];

  if (totalDays <= 0) return ticks;

  // Determine tick interval based on range
  let intervalDays: number;
  if (totalDays <= 30) intervalDays = 7;
  else if (totalDays <= 90) intervalDays = 14;
  else if (totalDays <= 180) intervalDays = 30;
  else intervalDays = 60;

  // Start from the first day boundary after rangeStart
  const startDate = new Date(rangeStart);
  startDate.setHours(0, 0, 0, 0);

  // Find first tick-worthy date
  let current = new Date(startDate);
  if (intervalDays >= 30) {
    // Snap to 1st of month
    current.setDate(1);
    if (current.getTime() < rangeStart) {
      current.setMonth(current.getMonth() + 1);
    }
  } else {
    // Snap to nearest Monday
    const day = current.getDay();
    const daysToMon = day === 0 ? 1 : (8 - day) % 7;
    current.setDate(current.getDate() + daysToMon);
  }

  while (current.getTime() <= rangeEnd) {
    const ms = current.getTime();
    const pct = ((ms - rangeStart) / range) * 100;
    const isMajor = intervalDays >= 30
      ? current.getDate() === 1
      : current.getDay() === 1 && Math.floor((ms - rangeStart) / (DAY_MS * intervalDays)) % 2 === 0;

    ticks.push({
      pct,
      label: intervalDays >= 30
        ? current.toLocaleDateString("en-US", { month: "short" })
        : current.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      major: isMajor || intervalDays >= 30,
    });

    if (intervalDays >= 30) {
      current.setMonth(current.getMonth() + 1);
    } else {
      current.setDate(current.getDate() + intervalDays);
    }
  }

  return ticks;
}

/* ── Hover date tracker ────────────────────────────────────────── */

function useHoverDate(
  rangeStart: number,
  rangeEnd: number,
) {
  const [hoverDate, setHoverDate] = useState<{ x: number; label: string } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  function handleMouseMove(e: React.MouseEvent) {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const pct = x / rect.width;
    const ms = rangeStart + pct * (rangeEnd - rangeStart);
    setHoverDate({ x, label: msToFullDate(ms) });
  }

  function handleMouseLeave() {
    setHoverDate(null);
  }

  return { hoverDate, containerRef, handleMouseMove, handleMouseLeave };
}

/* ── Component ─────────────────────────────────────────────────── */

interface RegulatoryGanttProps {
  filings: RegulatoryFiling[];
  presets: JurisdictionPreset[];
}

export function RegulatoryGantt({ filings, presets }: RegulatoryGanttProps) {
  const [tooltip, setTooltip] = useState<TooltipData | null>(null);

  const { rows, rangeStart, rangeEnd, todayPct, ticks } = useMemo(() => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const nowMs = now.getTime();
    let minMs = nowMs;
    let maxMs = nowMs;

    const rowData = filings.map((f) => {
      const history = parseHistory(f.phase_history);
      const deadlineMs = toMs(f.statutory_deadline);
      const phases = history.map((h) => {
        const start = toMs(h.start_date);
        const isCurrent = !h.end_date;
        // For the current (active) phase, use the filing's statutory_deadline
        // as the bar endpoint — this stays in sync when user edits the deadline.
        // For past phases, use the recorded end_date.
        const end = isCurrent
          ? (deadlineMs || nowMs)
          : (toMs(h.end_date) || nowMs);
        if (start && start < minMs) minMs = start;
        if (start && start > maxMs) maxMs = start;
        if (end > maxMs) maxMs = end;
        if (end < minMs) minMs = end;
        return { ...h, startMs: start, endMs: end };
      });

      if (deadlineMs) {
        if (deadlineMs > maxMs) maxMs = deadlineMs;
        if (deadlineMs < minMs) minMs = deadlineMs;
      }

      const filingMs = toMs(f.filing_date);
      if (filingMs) {
        if (filingMs < minMs) minMs = filingMs;
      }

      return { filing: f, phases, deadlineMs, filingMs };
    });

    const pad = 10 * DAY_MS;
    const rs = minMs - pad;
    const re = maxMs + pad;
    const range = re - rs;
    const tPct = range > 0 ? ((nowMs - rs) / range) * 100 : 50;
    const tickMarks = computeTicks(rs, re);

    return { rows: rowData, rangeStart: rs, rangeEnd: re, todayPct: tPct, ticks: tickMarks };
  }, [filings]);

  const { hoverDate, containerRef, handleMouseMove, handleMouseLeave } =
    useHoverDate(rangeStart, rangeEnd);

  if (filings.length === 0) return null;

  const range = rangeEnd - rangeStart;
  const rowHeight = 36;

  function showTooltip(
    e: React.MouseEvent,
    phase: PhaseHistoryEntry & { startMs: number | null; endMs: number },
    filing: RegulatoryFiling,
    isCurrent: boolean,
  ) {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setTooltip({
      x: rect.left + rect.width / 2,
      y: rect.top - 8,
      phase: phase.phase,
      startDate: phase.start_date,
      endDate: phase.end_date,
      deadline: phase.deadline,
      isCurrent,
      authority: filing.authority,
      daysLeft: isCurrent ? daysUntil(filing.statutory_deadline) : null,
    });
  }

  return (
    <div className="reg-gantt-v2">
      {/* Header with legend */}
      <div className="reg-gantt-v2-header">
        <span className="section-label">Regulatory Timeline</span>
        <div className="reg-gantt-v2-legend">
          <span className="reg-gantt-v2-legend-item">
            <span className="reg-gantt-v2-legend-bar reg-gantt-v2-legend-bar--prior" />
            Prior phase
          </span>
          <span className="reg-gantt-v2-legend-item">
            <span className="reg-gantt-v2-legend-bar reg-gantt-v2-legend-bar--current" />
            Current phase
          </span>
          <span className="reg-gantt-v2-legend-item">
            <span className="reg-gantt-v2-legend-dash" />
            Deadline
          </span>
          <span className="reg-gantt-v2-legend-item">
            <span className="reg-gantt-v2-legend-dot" />
            Filed
          </span>
        </div>
      </div>

      {/* Chart */}
      <div className="reg-gantt-v2-chart">
        {/* Labels column */}
        <div className="reg-gantt-v2-labels">
          {/* Spacer for date axis */}
          <div style={{ height: 24 }} />
          {rows.map(({ filing }) => {
            const color = authorityColor(filing.authority);
            const preset = presets.find((p) => p.authority === filing.authority);
            const currentPhaseLabel =
              preset?.phases.find((p) => p.key === filing.phase)?.label ||
              humanize(filing.phase || "");
            const days = filing.status === "completed" ? null : daysUntil(filing.statutory_deadline);

            return (
              <div key={filing.id} className="reg-gantt-v2-label" style={{ height: rowHeight }}>
                <span
                  className="badge"
                  style={{
                    color,
                    background: `color-mix(in srgb, ${color} 14%, transparent)`,
                    fontSize: "0.68rem",
                  }}
                >
                  {filing.authority}
                </span>
                <div className="reg-gantt-v2-label-text">
                  <span className="reg-gantt-v2-phase-name">{currentPhaseLabel}</span>
                  {days != null && (
                    <span
                      className="reg-gantt-v2-days-badge"
                      style={{
                        color: days <= 7 ? "var(--red)" : days <= 30 ? "var(--yellow)" : "var(--text-muted)",
                        fontWeight: days <= 7 ? 700 : 500,
                      }}
                    >
                      {days === 0 ? "Today" : days < 0 ? `${Math.abs(days)}d overdue` : `${days}d`}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bars column */}
        <div
          className="reg-gantt-v2-bars-col"
          ref={containerRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => { handleMouseLeave(); setTooltip(null); }}
        >
          {/* Date axis */}
          <div className="reg-gantt-v2-axis" style={{ height: 24 }}>
            {ticks.map((tick, i) => (
              <div
                key={i}
                className={`reg-gantt-v2-tick ${tick.major ? "reg-gantt-v2-tick--major" : ""}`}
                style={{ left: `${tick.pct}%` }}
              >
                <span className="reg-gantt-v2-tick-label">{tick.label}</span>
              </div>
            ))}
          </div>

          {/* Today line (spans full bar area) */}
          <div
            className="reg-gantt-v2-today"
            style={{ left: `${todayPct}%`, top: 0, bottom: 0 }}
          >
            <span className="reg-gantt-v2-today-flag">Today</span>
          </div>

          {/* Hover date crosshair */}
          {hoverDate && (
            <div className="reg-gantt-v2-hover" style={{ left: hoverDate.x }}>
              <span className="reg-gantt-v2-hover-label">{hoverDate.label}</span>
            </div>
          )}

          {/* Bar rows */}
          {rows.map(({ filing, phases, deadlineMs, filingMs }) => {
            const color = authorityColor(filing.authority);
            const isCompleted = filing.status === "completed";

            return (
              <div
                key={filing.id}
                className="reg-gantt-v2-bar-row"
                style={{ height: rowHeight, opacity: isCompleted ? 0.5 : 1 }}
              >
                {/* Grid lines from ticks */}
                {ticks.filter((t) => t.major).map((tick, i) => (
                  <div
                    key={i}
                    className="reg-gantt-v2-gridline"
                    style={{ left: `${tick.pct}%` }}
                  />
                ))}

                {/* Phase bars */}
                {phases.map((ph, i) => {
                  if (!ph.startMs) return null;
                  const left = ((ph.startMs - rangeStart) / range) * 100;
                  const width = Math.max(((ph.endMs - ph.startMs) / range) * 100, 0.8);
                  const isCurrent = !ph.end_date;
                  const barWidthPx = (width / 100) * 1000; // approximate for text fitting

                  return (
                    <div
                      key={i}
                      className={`reg-gantt-v2-bar ${isCurrent ? "reg-gantt-v2-bar--current" : "reg-gantt-v2-bar--prior"}`}
                      style={{
                        left: `${left}%`,
                        width: `${width}%`,
                        background: isCurrent
                          ? color
                          : undefined,
                        borderColor: !isCurrent ? color : undefined,
                      }}
                      onMouseEnter={(e) => showTooltip(e, ph, filing, isCurrent)}
                      onMouseLeave={() => setTooltip(null)}
                    >
                      {/* Phase name on bar (if wide enough) */}
                      {barWidthPx > 60 && (
                        <span className="reg-gantt-v2-bar-label">
                          {humanize(ph.phase)}
                        </span>
                      )}
                    </div>
                  );
                })}

                {/* Filing date dot */}
                {filingMs && (
                  <div
                    className="reg-gantt-v2-filing-dot"
                    style={{
                      left: `${((filingMs - rangeStart) / range) * 100}%`,
                      background: color,
                    }}
                    title={`Filed: ${msToFullDate(filingMs)}`}
                  />
                )}

                {/* Deadline marker (vertical dashed line + label) */}
                {deadlineMs && !isCompleted && (
                  <div
                    className="reg-gantt-v2-deadline"
                    style={{
                      left: `${((deadlineMs - rangeStart) / range) * 100}%`,
                      borderColor: color,
                    }}
                    title={`Deadline: ${msToFullDate(deadlineMs)}`}
                  >
                    <span className="reg-gantt-v2-deadline-label" style={{ color }}>
                      {msToDateStr(deadlineMs)}
                    </span>
                  </div>
                )}

                {/* Completed checkmark */}
                {isCompleted && phases.length > 0 && (() => {
                  const lastPhase = phases[phases.length - 1];
                  if (!lastPhase.startMs) return null;
                  const endPct = ((lastPhase.endMs - rangeStart) / range) * 100;
                  return (
                    <div
                      className="reg-gantt-v2-complete-mark"
                      style={{ left: `${endPct}%` }}
                      title="Completed"
                    >
                      ✓
                    </div>
                  );
                })()}
              </div>
            );
          })}
        </div>
      </div>

      {/* Tooltip */}
      {tooltip && (
        <div
          className="reg-gantt-v2-tooltip"
          style={{
            position: "fixed",
            left: tooltip.x,
            top: tooltip.y,
            transform: "translate(-50%, -100%)",
          }}
        >
          <div className="reg-gantt-v2-tooltip-title">
            {tooltip.authority} — {humanize(tooltip.phase)}
          </div>
          <div className="reg-gantt-v2-tooltip-row">
            {formatDate(tooltip.startDate)} → {tooltip.isCurrent ? "Present" : formatDate(tooltip.endDate)}
          </div>
          {tooltip.deadline && (
            <div className="reg-gantt-v2-tooltip-row">
              Deadline: {formatDate(tooltip.deadline)}
            </div>
          )}
          {tooltip.daysLeft != null && (
            <div
              className="reg-gantt-v2-tooltip-row"
              style={{
                fontWeight: 700,
                color: tooltip.daysLeft <= 7 ? "var(--red)" : tooltip.daysLeft <= 30 ? "var(--yellow)" : "inherit",
              }}
            >
              {tooltip.daysLeft === 0
                ? "Deadline is today"
                : tooltip.daysLeft < 0
                  ? `${Math.abs(tooltip.daysLeft)} days overdue`
                  : `${tooltip.daysLeft} days remaining`}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
