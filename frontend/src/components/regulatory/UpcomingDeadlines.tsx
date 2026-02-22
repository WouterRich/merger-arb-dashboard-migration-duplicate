import { useNavigate } from "react-router-dom";
import type { JurisdictionPreset, RegulatoryFiling } from "../../types";
import { authorityColor, daysUntil, formatDate, humanize } from "../../utils/format";

/* ── Upcoming Deadlines Widget ─────────────────────────────────── */

interface UpcomingDeadlinesProps {
  filings: RegulatoryFiling[];
  presets?: JurisdictionPreset[];
  maxItems?: number;
}

export function UpcomingDeadlines({
  filings,
  presets,
  maxItems = 8,
}: UpcomingDeadlinesProps) {
  const navigate = useNavigate();

  // Filter to pending filings with deadlines, sort by nearest first
  const upcoming = filings
    .filter((f) => f.status !== "completed" && f.statutory_deadline)
    .map((f) => ({ ...f, days: daysUntil(f.statutory_deadline) }))
    .filter((f) => f.days != null)
    .sort((a, b) => (a.days ?? 999) - (b.days ?? 999))
    .slice(0, maxItems);

  if (upcoming.length === 0) {
    return (
      <div className="reg-upcoming">
        <div className="reg-upcoming-header">
          <span className="section-label">Upcoming Deadlines</span>
        </div>
        <div className="text-muted" style={{ fontSize: "0.78rem", padding: "12px 0" }}>
          No pending deadlines
        </div>
      </div>
    );
  }

  return (
    <div className="reg-upcoming">
      <div className="reg-upcoming-header">
        <span className="section-label">Upcoming Deadlines</span>
        <span className="text-muted" style={{ fontSize: "0.68rem" }}>
          {upcoming.length} pending
        </span>
      </div>

      <div className="reg-upcoming-list">
        {upcoming.map((f) => {
          const color = authorityColor(f.authority);
          const days = f.days ?? 0;
          const urgencyColor =
            days <= 7 ? "var(--red)" : days <= 30 ? "var(--yellow)" : "var(--text-muted)";
          const isPast = days < 0;

          // Phase label from preset
          const preset = presets?.find((p) => p.authority === f.authority);
          const phaseLabel = preset?.phases.find((p) => p.key === f.phase)?.label || humanize(f.phase || "");

          return (
            <div
              key={f.id}
              className={`reg-upcoming-item ${isPast ? "reg-upcoming-item--past" : ""}`}
            >
              <div className="reg-upcoming-days" style={{ color: urgencyColor }}>
                {days === 0 ? "TODAY" : isPast ? `${Math.abs(days)}d ago` : `${days}d`}
              </div>
              <div className="reg-upcoming-detail">
                <div className="reg-upcoming-title">
                  <button
                    className="reg-ticker-link"
                    style={{ fontSize: "0.78rem" }}
                    onClick={() => navigate(`/deals/${f.deal_id}`, { state: { tab: "regulatory" } })}
                    title={`Go to ${f.target_ticker || f.target_company} → Regulatory`}
                  >
                    {f.target_ticker || "—"}
                  </button>
                  <span
                    className="badge"
                    style={{
                      color,
                      background: `color-mix(in srgb, ${color} 14%, transparent)`,
                      fontSize: "0.62rem",
                      padding: "1px 6px",
                    }}
                  >
                    {f.authority}
                  </span>
                </div>
                <div className="text-muted" style={{ fontSize: "0.72rem" }}>
                  {phaseLabel} · {formatDate(f.statutory_deadline)}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
