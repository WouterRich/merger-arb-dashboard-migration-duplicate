import { useCallback } from "react";
import { Link } from "react-router-dom";
import { useApi } from "../hooks/useApi";
import { listDeals } from "../api/deals";
import { getSpreadsOverview } from "../api/spreads";
import { listCalendarEvents } from "../api/calendar";
import { StatusBadge } from "../components/common";
import { formatNumber, formatPct, formatDate, spreadColor } from "../utils/format";
import type {
  CalendarEvent,
  DealListResponse,
  SpreadsOverview,
} from "../types";

export default function DashboardPage() {
  const dealsFetcher = useCallback(() => listDeals(), []);
  const spreadsFetcher = useCallback(() => getSpreadsOverview(), []);
  const calendarFetcher = useCallback(() => listCalendarEvents(), []);

  const { data: dealsData } = useApi<DealListResponse>(dealsFetcher);
  const { data: overview } = useApi<SpreadsOverview>(spreadsFetcher);
  const { data: calendarEvents } = useApi<CalendarEvent[]>(calendarFetcher);

  const deals = dealsData?.items ?? [];
  const totals = overview?.totals;

  const activeDeals = deals.filter((d) => d.status === "active").length;

  const statusCounts = (
    ["active", "pending", "closed", "terminated"] as const
  ).map((s) => ({ label: s, count: deals.filter((d) => d.status === s).length }));

  const today = new Date();

  // Deals approaching expected close (within 60 days)
  const approachingClose = deals
    .filter((d) => {
      if (!d.expected_close_date) return false;
      const days = Math.ceil(
        (new Date(d.expected_close_date).getTime() - today.getTime()) /
          86_400_000,
      );
      return days >= 0 && days <= 60;
    })
    .sort((a, b) =>
      (a.expected_close_date ?? "").localeCompare(b.expected_close_date ?? ""),
    );

  // Calendar events in next 7 days
  const upcoming7Days = (calendarEvents ?? [])
    .filter((e) => {
      if (!e.event_date) return false;
      const daysAway = Math.ceil(
        (new Date(e.event_date + "T00:00:00").getTime() - today.getTime()) /
          86_400_000,
      );
      return daysAway >= 0 && daysAway <= 7;
    })
    .sort((a, b) => a.event_date.localeCompare(b.event_date));

  // Top 10 deals by potential gain
  const top10ByGain = [...(overview?.spreads ?? [])]
    .filter((r) => r.gain_eur != null)
    .sort((a, b) => (b.gain_eur ?? 0) - (a.gain_eur ?? 0))
    .slice(0, 10);

  const STATUS_COLORS: Record<string, string> = {
    active: "var(--green)",
    pending: "#f59e0b",
    closed: "var(--text-muted)",
    terminated: "var(--red, #ef4444)",
  };

  return (
    <div style={{ padding: "24px 28px", maxWidth: 1200 }}>
      <h1 style={{ fontSize: "1.1rem", fontWeight: 600, marginBottom: 20 }}>
        Portfolio Dashboard
      </h1>

      {/* ── Summary Cards ─────────────────────────────────────── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(5, 1fr)",
          gap: 14,
          marginBottom: 24,
        }}
      >
        <SummaryCard
          label="Active Deals"
          value={String(activeDeals)}
          sub={`${deals.length} total`}
        />
        <SummaryCard
          label="Avg Ann Gross"
          value={
            totals?.avg_ann_gross != null
              ? formatPct(totals.avg_ann_gross, 1)
              : "—"
          }
          sub="avg gross annualised"
        />
        <SummaryCard
          label="Avg Ann Net"
          value={
            totals?.avg_ann_net != null
              ? formatPct(totals.avg_ann_net, 1)
              : "—"
          }
          sub="avg net annualised"
        />
        <SummaryCard
          label="Total Potential Gain"
          value={
            totals?.gain_eur != null
              ? `€${formatNumber(totals.gain_eur, 0)}`
              : "—"
          }
          sub={`${totals?.count ?? 0} positions`}
        />
        <SummaryCard
          label="Avg Impl Prob"
          value={
            totals?.avg_impl_prob != null
              ? `${totals.avg_impl_prob.toFixed(1)}%`
              : "—"
          }
          sub="implied probability"
        />
      </div>

      {/* ── Main content ──────────────────────────────────────── */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 340px", gap: 20, alignItems: "start" }}>
        {/* Left column */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Status breakdown */}
          <div className="card" style={{ padding: "16px 18px" }}>
            <h2 className="section-label" style={{ marginBottom: 12 }}>
              Deal Status
            </h2>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {statusCounts.map(({ label, count }) => (
                <Link
                  key={label}
                  to="/deals"
                  style={{ textDecoration: "none" }}
                >
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 6,
                      padding: "5px 12px",
                      borderRadius: 20,
                      background: "var(--bg-secondary)",
                      border: "1px solid var(--border-subtle)",
                      fontSize: "0.82rem",
                      fontWeight: 500,
                      cursor: "pointer",
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        background: STATUS_COLORS[label] ?? "var(--text-muted)",
                        flexShrink: 0,
                      }}
                    />
                    <span style={{ textTransform: "capitalize" }}>{label}</span>
                    <span
                      style={{
                        fontWeight: 700,
                        color: STATUS_COLORS[label] ?? "var(--text-muted)",
                      }}
                    >
                      {count}
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </div>

          {/* Approaching expected close date */}
          <div className="card" style={{ padding: "16px 18px" }}>
            <h2 className="section-label" style={{ marginBottom: 12 }}>
              Approaching Expected Close Date{" "}
              <span style={{ fontWeight: 400, color: "var(--text-muted)" }}>
                (within 60 days)
              </span>
            </h2>
            {approachingClose.length === 0 ? (
              <p style={{ color: "var(--text-muted)", fontSize: "0.83rem" }}>
                No deals closing within 60 days.
              </p>
            ) : (
              <table
                style={{
                  width: "100%",
                  tableLayout: "fixed",
                  fontSize: "0.83rem",
                  borderCollapse: "collapse",
                }}
              >
                <colgroup>
                  <col style={{ width: "12%" }} />
                  <col style={{ width: "40%" }} />
                  <col style={{ width: "22%" }} />
                  <col style={{ width: "26%" }} />
                </colgroup>
                <thead>
                  <tr>
                    {["Ticker", "Company", "Close Date", "Days Left"].map(
                      (h) => (
                        <th
                          key={h}
                          style={{
                            textAlign: "left",
                            padding: "4px 6px",
                            borderBottom: "1px solid var(--border-subtle)",
                            color: "var(--text-muted)",
                            fontSize: "0.73rem",
                            fontWeight: 600,
                            textTransform: "uppercase",
                            letterSpacing: "0.04em",
                          }}
                        >
                          {h}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {approachingClose.map((deal) => {
                    const daysLeft = Math.ceil(
                      (new Date(deal.expected_close_date!).getTime() -
                        today.getTime()) /
                        86_400_000,
                    );
                    const urgency =
                      daysLeft <= 14
                        ? "#ef4444"
                        : daysLeft <= 30
                          ? "#f59e0b"
                          : "var(--text-secondary)";
                    return (
                      <tr key={deal.id}>
                        <td style={{ padding: "5px 6px" }}>
                          <Link
                            to={`/deals/${deal.id}`}
                            style={{
                              color: "var(--accent)",
                              textDecoration: "none",
                              fontWeight: 500,
                            }}
                          >
                            {deal.target_ticker ?? "—"}
                          </Link>
                        </td>
                        <td
                          style={{
                            padding: "5px 6px",
                            color: "var(--text-secondary)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {deal.target_company}
                        </td>
                        <td
                          style={{
                            padding: "5px 6px",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {formatDate(deal.expected_close_date)}
                        </td>
                        <td
                          style={{
                            padding: "5px 6px",
                            color: urgency,
                            fontWeight: daysLeft <= 14 ? 600 : 400,
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {daysLeft === 0 ? "Today" : `${daysLeft}d`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Top 10 deals by potential gain */}
          <div className="card" style={{ padding: "16px 18px" }}>
            <h2 className="section-label" style={{ marginBottom: 12 }}>
              Top 10 by Potential Gain
            </h2>
            {top10ByGain.length === 0 ? (
              <p style={{ color: "var(--text-muted)", fontSize: "0.83rem" }}>
                No spread data available.
              </p>
            ) : (
              <table
                style={{
                  width: "100%",
                  tableLayout: "fixed",
                  fontSize: "0.83rem",
                  borderCollapse: "collapse",
                }}
              >
                <colgroup>
                  <col style={{ width: "6%" }} />
                  <col style={{ width: "13%" }} />
                  <col style={{ width: "19%" }} />
                  <col style={{ width: "18%" }} />
                  <col style={{ width: "18%" }} />
                  <col style={{ width: "26%" }} />
                </colgroup>
                <thead>
                  <tr>
                    {["Risk", "Ticker", "Status", "Ann Gross %", "Ann Net %", "Potential Gain €"].map(
                      (h) => (
                        <th
                          key={h}
                          style={{
                            textAlign: h === "Risk" ? "center" : (h === "Ann Gross %" || h === "Ann Net %" || h === "Potential Gain €") ? "right" : "left",
                            padding: "4px 6px",
                            borderBottom: "1px solid var(--border-subtle)",
                            color: "var(--text-muted)",
                            fontSize: "0.73rem",
                            fontWeight: 600,
                            textTransform: "uppercase",
                            letterSpacing: "0.04em",
                          }}
                        >
                          {h}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {top10ByGain.map((row) => (
                    <tr key={row.deal_id}>
                      <td style={{ padding: "5px 6px", textAlign: "center" }}>
                        {row.risk_flag ? (
                          <span style={{
                            display: "inline-block", width: 10, height: 10, borderRadius: "50%",
                            background: row.risk_flag === "green" ? "#2ea86f" : row.risk_flag === "yellow" ? "#f59e0b" : "#ef4444",
                          }} />
                        ) : (
                          <span style={{
                            display: "inline-block", width: 10, height: 10, borderRadius: "50%",
                            border: "1.5px solid var(--border)",
                          }} />
                        )}
                      </td>
                      <td style={{ padding: "5px 6px" }}>
                        <Link
                          to={`/deals/${row.deal_id}`}
                          style={{
                            color: "var(--accent)",
                            textDecoration: "none",
                            fontWeight: 500,
                          }}
                        >
                          {row.target_ticker ?? "—"}
                        </Link>
                      </td>
                      <td style={{ padding: "5px 6px" }}>
                        {row.status ? <StatusBadge status={row.status} /> : "—"}
                      </td>
                      <td
                        style={{
                          padding: "5px 6px",
                          textAlign: "right",
                          fontVariantNumeric: "tabular-nums",
                          color: "var(--text-secondary)",
                        }}
                      >
                        {formatPct(row.ann_gross)}
                      </td>
                      <td
                        style={{
                          padding: "5px 6px",
                          textAlign: "right",
                          fontVariantNumeric: "tabular-nums",
                          color: "var(--text-secondary)",
                        }}
                      >
                        {formatPct(row.ann_net)}
                      </td>
                      <td
                        style={{
                          padding: "5px 6px",
                          textAlign: "right",
                          fontVariantNumeric: "tabular-nums",
                          fontWeight: 600,
                          color: spreadColor(row.gain_eur),
                        }}
                      >
                        {formatNumber(row.gain_eur, 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Right column — upcoming 7-day calendar events */}
        <div className="card" style={{ padding: "16px 18px" }}>
          <h2 className="section-label" style={{ marginBottom: 12 }}>
            Upcoming Events{" "}
            <span style={{ fontWeight: 400, color: "var(--text-muted)" }}>
              (next 7 days)
            </span>
          </h2>
          <div
            style={{
              maxHeight: 480,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              gap: 2,
            }}
          >
            {upcoming7Days.length === 0 ? (
              <p style={{ color: "var(--text-muted)", fontSize: "0.83rem" }}>
                No events in the next 7 days.
              </p>
            ) : (
              upcoming7Days.map((evt) => {
                const daysAway = Math.ceil(
                  (new Date(evt.event_date + "T00:00:00").getTime() -
                    today.getTime()) /
                    86_400_000,
                );
                return (
                  <div
                    key={evt.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      fontSize: "0.82rem",
                      padding: "5px 0",
                      borderBottom: "1px solid var(--border-subtle)",
                    }}
                  >
                    <span
                      style={{
                        fontVariantNumeric: "tabular-nums",
                        minWidth: 36,
                        color: daysAway === 0 ? "var(--accent)" : "var(--text-muted)",
                        fontWeight: daysAway === 0 ? 600 : 400,
                        fontSize: "0.75rem",
                      }}
                    >
                      {daysAway === 0 ? "Today" : `${daysAway}d`}
                    </span>
                    <Link
                      to={`/deals/${evt.deal_id}`}
                      style={{
                        fontWeight: 500,
                        color: "var(--accent)",
                        textDecoration: "none",
                        minWidth: 48,
                        fontSize: "0.8rem",
                      }}
                    >
                      {evt.target_ticker ?? "—"}
                    </Link>
                    <span
                      style={{
                        color: "var(--text-secondary)",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {evt.event_title}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

interface SummaryCardProps {
  label: string;
  value: string;
  sub: string;
  accent?: string;
}

function SummaryCard({ label, value, sub, accent }: SummaryCardProps) {
  return (
    <div
      className="card"
      style={{ padding: "14px 16px" }}
    >
      <div
        className="section-label"
        style={{ marginBottom: 6 }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: "1.6rem",
          fontWeight: 700,
          lineHeight: 1.1,
          color: accent ?? "var(--text-primary)",
          fontVariantNumeric: "tabular-nums",
          marginBottom: 4,
        }}
      >
        {value}
      </div>
      <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
        {sub}
      </div>
    </div>
  );
}
