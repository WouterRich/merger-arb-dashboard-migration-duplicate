import { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useApi } from "../hooks/useApi";
import { listDeals } from "../api/deals";
import { getSpreadsOverview, getMovers } from "../api/spreads";
import { listCalendarEvents } from "../api/calendar";
import { listRegulatoryFilings, listJurisdictions } from "../api/regulatory";
import { StatusBadge } from "../components/common";
import { UpcomingDeadlines } from "../components/regulatory/UpcomingDeadlines";
import {
  formatNumber,
  formatPct,
  formatDate,
  spreadColor,
  regionColor,
} from "../utils/format";
import type {
  CalendarEvent,
  DealListResponse,
  JurisdictionPreset,
  MoverRow,
  RegulatoryFiling,
  SpreadRow,
  SpreadsOverview,
} from "../types";

export default function DashboardPage() {
  const dealsFetcher = useCallback(() => listDeals(), []);
  const spreadsFetcher = useCallback(() => getSpreadsOverview(), []);
  const calendarFetcher = useCallback(() => listCalendarEvents(), []);
  const filingsFetcher = useCallback(() => listRegulatoryFilings(), []);
  const presetsFetcher = useCallback(() => listJurisdictions(), []);
  const moversFetcher = useCallback(() => getMovers(), []);

  const { data: dealsData } = useApi<DealListResponse>(dealsFetcher);
  const { data: overview } = useApi<SpreadsOverview>(spreadsFetcher);
  const { data: calendarEvents } = useApi<CalendarEvent[]>(calendarFetcher);
  const { data: filings } = useApi<RegulatoryFiling[]>(filingsFetcher);
  const { data: presets } = useApi<JurisdictionPreset[]>(presetsFetcher);
  const { data: movers } = useApi<MoverRow[]>(moversFetcher);

  const [closeDays, setCloseDays] = useState<30 | 60 | 90>(60);
  const [showAllTop10, setShowAllTop10] = useState(false);
  const [vizMode, setVizMode] = useState<"count" | "notional">("count");
  const [moversTab, setMoversTab] = useState<"1d" | "1w" | "1m">("1d");

  const deals = dealsData?.items ?? [];
  const totals = overview?.totals;
  const activeDeals = deals.filter((d) => d.status === "active").length;

  const statusCounts = (
    ["active", "pending", "closed", "terminated"] as const
  ).map((s) => ({ label: s, count: deals.filter((d) => d.status === s).length }));

  const today = new Date();

  // Weighted avg implied probability by gain_eur
  const weightedImplProb = useMemo(() => {
    const rows = (overview?.spreads ?? []).filter(
      (r) => r.impl_prob != null && r.gain_eur != null && r.gain_eur > 0,
    );
    const sumWeight = rows.reduce((s, r) => s + r.gain_eur!, 0);
    if (sumWeight === 0) return null;
    return rows.reduce((s, r) => s + r.impl_prob! * r.gain_eur!, 0) / sumWeight;
  }, [overview]);

  // Deals approaching expected close
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const approachingClose = useMemo(
    () =>
      deals
        .filter((d) => {
          if (!d.expected_close_date) return false;
          const days = Math.ceil(
            (new Date(d.expected_close_date).getTime() - today.getTime()) /
              86_400_000,
          );
          return days >= 0 && days <= closeDays;
        })
        .sort((a, b) =>
          (a.expected_close_date ?? "").localeCompare(b.expected_close_date ?? ""),
        ),
    [deals, closeDays], // eslint-disable-line react-hooks/exhaustive-deps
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

  // All deals sorted by gain — show-more toggle applies to display
  const top10ByGain = useMemo(
    () =>
      [...(overview?.spreads ?? [])]
        .filter((r) => r.gain_eur != null)
        .sort((a, b) => (b.gain_eur ?? 0) - (a.gain_eur ?? 0)),
    [overview],
  );
  const displayedTop10 = showAllTop10 ? top10ByGain : top10ByGain.slice(0, 10);

  // Top movers sorted by abs delta for selected tab
  const sortedMovers = useMemo(() => {
    if (!movers) return [];
    const getD = (m: MoverRow) =>
      moversTab === "1d" ? m.delta_1d : moversTab === "1w" ? m.delta_1w : m.delta_1m;
    return [...movers]
      .filter((m) => m.current_ann_gross != null)
      .sort((a, b) => Math.abs(getD(b) ?? 0) - Math.abs(getD(a) ?? 0))
      .slice(0, 8);
  }, [movers, moversTab]);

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
          value={totals?.avg_ann_gross != null ? formatPct(totals.avg_ann_gross) : "—"}
          sub="avg gross annualised"
        />
        <SummaryCard
          label="Avg Ann Net"
          value={totals?.avg_ann_net != null ? formatPct(totals.avg_ann_net) : "—"}
          sub="avg net annualised"
        />
        <SummaryCard
          label="Total Potential Gain"
          value={totals?.gain_eur != null ? `€${formatNumber(totals.gain_eur, 0)}` : "—"}
          sub={`${totals?.count ?? 0} positions`}
        />
        <SummaryCard
          label="Avg Impl Prob"
          value={
            weightedImplProb != null
              ? `${weightedImplProb.toFixed(1)}%`
              : totals?.avg_impl_prob != null
                ? `${totals.avg_impl_prob.toFixed(1)}%`
                : "—"
          }
          sub="weighted by gain €"
        />
      </div>

      {/* ── Visualization Row ─────────────────────────────────── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: 14,
          marginBottom: 24,
        }}
      >
        <RiskDistributionCard
          spreads={overview?.spreads ?? []}
          mode={vizMode}
          onModeChange={setVizMode}
        />
        <DealTypeMixCard spreads={overview?.spreads ?? []} mode={vizMode} />
        <RegionDonutCard spreads={overview?.spreads ?? []} mode={vizMode} />
      </div>

      {/* ── Main content ──────────────────────────────────────── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 340px",
          gap: 20,
          alignItems: "start",
        }}
      >
        {/* Left column */}
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Status breakdown */}
          <div className="card" style={{ padding: "16px 18px" }}>
            <h2 className="section-label" style={{ marginBottom: 12 }}>
              Deal Status
            </h2>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {statusCounts.map(({ label, count }) => (
                <Link key={label} to="/deals" style={{ textDecoration: "none" }}>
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
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 12,
              }}
            >
              <h2 className="section-label" style={{ margin: 0 }}>
                Approaching Expected Close
              </h2>
              <div style={{ display: "flex", gap: 4 }}>
                {([30, 60, 90] as const).map((d) => (
                  <button
                    key={d}
                    onClick={() => setCloseDays(d)}
                    style={{
                      padding: "2px 10px",
                      borderRadius: 12,
                      border: "1px solid var(--border-subtle)",
                      background: closeDays === d ? "var(--accent)" : "transparent",
                      color: closeDays === d ? "#fff" : "var(--text-secondary)",
                      fontSize: "0.72rem",
                      fontWeight: closeDays === d ? 600 : 400,
                      cursor: "pointer",
                    }}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>
            {approachingClose.length === 0 ? (
              <p style={{ color: "var(--text-muted)", fontSize: "0.83rem" }}>
                No deals closing within {closeDays} days.
              </p>
            ) : (
              <div style={{ overflowY: "auto", maxHeight: 260 }}>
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
                <thead style={{ position: "sticky", top: 0, zIndex: 1, background: "var(--bg-secondary)" }}>
                  <tr>
                    {["Ticker", "Company", "Close Date", "Days Left"].map((h) => (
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
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {approachingClose.map((deal) => {
                    const daysLeft = Math.ceil(
                      (new Date(deal.expected_close_date!).getTime() -
                        today.getTime()) /
                        86_400_000,
                    );
                    const urgencyBorder =
                      daysLeft <= 14
                        ? "#ef4444"
                        : daysLeft <= 30
                          ? "#f59e0b"
                          : "transparent";
                    return (
                      <tr
                        key={deal.id}
                        style={{ borderLeft: `3px solid ${urgencyBorder}` }}
                      >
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
                            color:
                              daysLeft <= 14
                                ? "#ef4444"
                                : daysLeft <= 30
                                  ? "#f59e0b"
                                  : "var(--text-secondary)",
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
              </div>
            )}
          </div>

          {/* Top Movers */}
          <div className="card" style={{ padding: "16px 18px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 12,
              }}
            >
              <h2 className="section-label" style={{ margin: 0 }}>
                Top Movers — Ann Gross %
              </h2>
              <div style={{ display: "flex", gap: 4 }}>
                {(["1d", "1w", "1m"] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setMoversTab(tab)}
                    style={{
                      padding: "2px 10px",
                      borderRadius: 12,
                      border: "1px solid var(--border-subtle)",
                      background: moversTab === tab ? "var(--accent)" : "transparent",
                      color: moversTab === tab ? "#fff" : "var(--text-secondary)",
                      fontSize: "0.72rem",
                      fontWeight: moversTab === tab ? 600 : 400,
                      cursor: "pointer",
                      textTransform: "uppercase",
                    }}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            </div>
            {sortedMovers.length === 0 ? (
              <p style={{ color: "var(--text-muted)", fontSize: "0.83rem" }}>
                No mover data available.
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
                  <col style={{ width: "18%" }} />
                  <col style={{ width: "20%" }} />
                  <col style={{ width: "22%" }} />
                  <col style={{ width: "20%" }} />
                  <col style={{ width: "20%" }} />
                </colgroup>
                <thead>
                  <tr>
                    {[
                      "Ticker",
                      "Status",
                      "Current",
                      `${moversTab.toUpperCase()} Δ`,
                      "Date",
                    ].map((h, i) => (
                      <th
                        key={h}
                        style={{
                          textAlign: i >= 2 ? "right" : "left",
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
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedMovers.map((row) => {
                    const delta =
                      moversTab === "1d"
                        ? row.delta_1d
                        : moversTab === "1w"
                          ? row.delta_1w
                          : row.delta_1m;
                    const deltaColor =
                      delta == null
                        ? "var(--text-muted)"
                        : delta > 0
                          ? "#2ea86f"
                          : delta < 0
                            ? "#ef4444"
                            : "var(--text-secondary)";
                    return (
                      <tr key={row.deal_id}>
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
                          {row.status ? (
                            <StatusBadge status={row.status} />
                          ) : (
                            "—"
                          )}
                        </td>
                        <td
                          style={{
                            padding: "5px 6px",
                            textAlign: "right",
                            fontVariantNumeric: "tabular-nums",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {row.current_ann_gross != null
                            ? formatPct(row.current_ann_gross)
                            : "—"}
                        </td>
                        <td
                          style={{
                            padding: "5px 6px",
                            textAlign: "right",
                            fontVariantNumeric: "tabular-nums",
                            fontWeight: 600,
                            color: deltaColor,
                          }}
                        >
                          {delta != null
                            ? `${delta > 0 ? "+" : ""}${delta.toFixed(1)}%`
                            : "—"}
                        </td>
                        <td
                          style={{
                            padding: "5px 6px",
                            textAlign: "right",
                            color: "var(--text-muted)",
                            fontSize: "0.75rem",
                          }}
                        >
                          {formatDate(row.px_date)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Top deals by potential gain */}
          <div className="card" style={{ padding: "16px 18px" }}>
            <h2 className="section-label" style={{ marginBottom: 12 }}>
              Top by Potential Gain
            </h2>
            {top10ByGain.length === 0 ? (
              <p style={{ color: "var(--text-muted)", fontSize: "0.83rem" }}>
                No spread data available.
              </p>
            ) : (
              <>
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
                      {[
                        "Risk",
                        "Ticker",
                        "Status",
                        "Ann Gross %",
                        "Ann Net %",
                        "Potential Gain €",
                      ].map((h) => (
                        <th
                          key={h}
                          style={{
                            textAlign:
                              h === "Risk"
                                ? "center"
                                : h === "Ann Gross %" ||
                                    h === "Ann Net %" ||
                                    h === "Potential Gain €"
                                  ? "right"
                                  : "left",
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
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {displayedTop10.map((row) => (
                      <tr key={row.deal_id}>
                        <td style={{ padding: "5px 6px", textAlign: "center" }}>
                          {row.risk_flag ? (
                            <span
                              style={{
                                display: "inline-block",
                                width: 10,
                                height: 10,
                                borderRadius: "50%",
                                background:
                                  row.risk_flag === "green"
                                    ? "#2ea86f"
                                    : row.risk_flag === "yellow"
                                      ? "#f59e0b"
                                      : "#ef4444",
                              }}
                            />
                          ) : (
                            <span
                              style={{
                                display: "inline-block",
                                width: 10,
                                height: 10,
                                borderRadius: "50%",
                                border: "1.5px solid var(--border)",
                              }}
                            />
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
                          {row.status ? (
                            <StatusBadge status={row.status} />
                          ) : (
                            "—"
                          )}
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
                {top10ByGain.length > 10 && (
                  <div style={{ marginTop: 8, textAlign: "center" }}>
                    <button
                      onClick={() => setShowAllTop10((v) => !v)}
                      style={{
                        background: "none",
                        border: "1px solid var(--border-subtle)",
                        borderRadius: 12,
                        padding: "3px 14px",
                        fontSize: "0.75rem",
                        color: "var(--text-secondary)",
                        cursor: "pointer",
                      }}
                    >
                      {showAllTop10 ? "Show less" : `Show all ${top10ByGain.length}`}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right column — sticky so it stays in view while left column scrolls */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 16,
            position: "sticky",
            top: 24,
            alignSelf: "flex-start",
          }}
        >
          {/* 7-day calendar events */}
          <div className="card" style={{ padding: "16px 18px" }}>
            <h2 className="section-label" style={{ marginBottom: 12 }}>
              Upcoming Events{" "}
              <span style={{ fontWeight: 400, color: "var(--text-muted)" }}>
                (next 7 days)
              </span>
            </h2>
            <div
              style={{
                maxHeight: 300,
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
                          color:
                            daysAway === 0 ? "var(--accent)" : "var(--text-muted)",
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
                      <Link
                        to={`/deals/${evt.deal_id}`}
                        style={{
                          color: "var(--text-secondary)",
                          textDecoration: "none",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {evt.event_title}
                      </Link>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Regulatory deadlines */}
          {filings && (
            <div className="card" style={{ padding: 16 }}>
              <div style={{ overflowY: "auto", maxHeight: 300 }}>
                <UpcomingDeadlines
                  filings={filings}
                  presets={presets ?? []}
                  maxItems={12}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Sub-components ─────────────────────────────────────────────

interface SummaryCardProps {
  label: string;
  value: string;
  sub: string;
  accent?: string;
}

function SummaryCard({ label, value, sub, accent }: SummaryCardProps) {
  return (
    <div className="card" style={{ padding: "14px 16px" }}>
      <div className="section-label" style={{ marginBottom: 6 }}>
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
      <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{sub}</div>
    </div>
  );
}

// ── Risk Distribution Card ─────────────────────────────────────

interface RiskDistributionCardProps {
  spreads: SpreadRow[];
  mode: "count" | "notional";
  onModeChange: (m: "count" | "notional") => void;
}

function RiskDistributionCard({
  spreads,
  mode,
  onModeChange,
}: RiskDistributionCardProps) {
  const segments = useMemo(() => {
    const defs: Array<{ flag: string | null; label: string; color: string }> = [
      { flag: "green", label: "Green", color: "#2ea86f" },
      { flag: "yellow", label: "Yellow", color: "#f59e0b" },
      { flag: "red", label: "Red", color: "#ef4444" },
      { flag: null, label: "Unset", color: "var(--border)" },
    ];
    return defs.map(({ flag, label, color }) => {
      const rows = spreads.filter((r) =>
        flag === null ? r.risk_flag == null : r.risk_flag === flag,
      );
      const count = rows.length;
      const notional = rows.reduce((s, r) => s + (r.gain_eur ?? 0), 0);
      return { label, color, count, notional };
    });
  }, [spreads]);

  const total = segments.reduce(
    (s, seg) => s + (mode === "count" ? seg.count : seg.notional),
    0,
  );

  return (
    <div className="card" style={{ padding: "14px 16px" }}>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: 10,
        }}
      >
        <span className="section-label">Risk Distribution</span>
        <div style={{ display: "flex", gap: 3 }}>
          {(["count", "notional"] as const).map((m) => (
            <button
              key={m}
              onClick={() => onModeChange(m)}
              style={{
                padding: "1px 8px",
                borderRadius: 10,
                border: "1px solid var(--border-subtle)",
                background: mode === m ? "var(--accent)" : "transparent",
                color: mode === m ? "#fff" : "var(--text-muted)",
                fontSize: "0.65rem",
                cursor: "pointer",
              }}
            >
              {m === "notional" ? "€" : "#"}
            </button>
          ))}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          height: 16,
          borderRadius: 8,
          overflow: "hidden",
          gap: 1,
          background: "var(--bg-secondary)",
        }}
      >
        {segments.map((seg) => {
          const val = mode === "count" ? seg.count : seg.notional;
          const pct = total > 0 ? (val / total) * 100 : 0;
          if (pct <= 0) return null;
          return (
            <div
              key={seg.label}
              title={`${seg.label}: ${mode === "count" ? seg.count : `€${formatNumber(seg.notional, 0)}`}`}
              style={{ flex: pct, background: seg.color, minWidth: 2 }}
            />
          );
        })}
      </div>
      <div style={{ display: "flex", gap: 10, marginTop: 8, flexWrap: "wrap" }}>
        {segments
          .filter((seg) => (mode === "count" ? seg.count > 0 : seg.notional > 0))
          .map((seg) => (
            <span
              key={seg.label}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 4,
                fontSize: "0.72rem",
                color: "var(--text-secondary)",
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  background: seg.color,
                  flexShrink: 0,
                }}
              />
              {seg.label}{" "}
              <span style={{ fontWeight: 600 }}>
                {mode === "count"
                  ? seg.count
                  : `€${formatNumber(seg.notional, 0)}`}
              </span>
            </span>
          ))}
      </div>
    </div>
  );
}

// ── Deal Type Mix Card ─────────────────────────────────────────

interface DealTypeMixCardProps {
  spreads: SpreadRow[];
  mode: "count" | "notional";
}

function DealTypeMixCard({ spreads, mode }: DealTypeMixCardProps) {
  const segments = useMemo(() => {
    const defs: Array<{ type: string; label: string; color: string }> = [
      { type: "cash", label: "Cash", color: "#3b7dd8" },
      { type: "stock", label: "Stock", color: "#8b5cf6" },
      { type: "combo", label: "Combo", color: "#e8760b" },
    ];
    return defs.map(({ type, label, color }) => {
      const rows = spreads.filter(
        (r) => r.deal_type?.toLowerCase() === type,
      );
      const count = rows.length;
      const notional = rows.reduce((s, r) => s + (r.gain_eur ?? 0), 0);
      return { label, color, count, notional };
    });
  }, [spreads]);

  const total = segments.reduce(
    (s, seg) => s + (mode === "count" ? seg.count : seg.notional),
    0,
  );

  return (
    <div className="card" style={{ padding: "14px 16px" }}>
      <div style={{ marginBottom: 10 }}>
        <span className="section-label">Deal Type Mix</span>
      </div>
      <div
        style={{
          display: "flex",
          height: 16,
          borderRadius: 8,
          overflow: "hidden",
          gap: 1,
          background: "var(--bg-secondary)",
        }}
      >
        {segments.map((seg) => {
          const val = mode === "count" ? seg.count : seg.notional;
          const pct = total > 0 ? (val / total) * 100 : 0;
          if (pct <= 0) return null;
          return (
            <div
              key={seg.label}
              title={`${seg.label}: ${mode === "count" ? seg.count : `€${formatNumber(seg.notional, 0)}`}`}
              style={{ flex: pct, background: seg.color, minWidth: 2 }}
            />
          );
        })}
      </div>
      <div style={{ display: "flex", gap: 10, marginTop: 8, flexWrap: "wrap" }}>
        {segments
          .filter((seg) => (mode === "count" ? seg.count > 0 : seg.notional > 0))
          .map((seg) => (
            <span
              key={seg.label}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 4,
                fontSize: "0.72rem",
                color: "var(--text-secondary)",
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  background: seg.color,
                  flexShrink: 0,
                }}
              />
              {seg.label}{" "}
              <span style={{ fontWeight: 600 }}>
                {mode === "count"
                  ? seg.count
                  : `€${formatNumber(seg.notional, 0)}`}
              </span>
            </span>
          ))}
      </div>
    </div>
  );
}

// ── Region Donut Card ──────────────────────────────────────────

/** Compute an SVG arc path for a donut slice. */
function sectorPath(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  startDeg: number,
  sweep: number,
): string {
  const clampedSweep = Math.min(sweep, 359.999);
  const toRad = (deg: number) => ((deg - 90) * Math.PI) / 180;
  const startRad = toRad(startDeg);
  const endRad = toRad(startDeg + clampedSweep);
  const large = clampedSweep > 180 ? 1 : 0;
  const ox1 = cx + outerR * Math.cos(startRad);
  const oy1 = cy + outerR * Math.sin(startRad);
  const ox2 = cx + outerR * Math.cos(endRad);
  const oy2 = cy + outerR * Math.sin(endRad);
  const ix1 = cx + innerR * Math.cos(endRad);
  const iy1 = cy + innerR * Math.sin(endRad);
  const ix2 = cx + innerR * Math.cos(startRad);
  const iy2 = cy + innerR * Math.sin(startRad);
  return `M ${ox1} ${oy1} A ${outerR} ${outerR} 0 ${large} 1 ${ox2} ${oy2} L ${ix1} ${iy1} A ${innerR} ${innerR} 0 ${large} 0 ${ix2} ${iy2} Z`;
}

interface RegionDonutCardProps {
  spreads: SpreadRow[];
  mode: "count" | "notional";
}

function RegionDonutCard({ spreads, mode }: RegionDonutCardProps) {
  const REGIONS = ["NA", "EU", "APAC", "LATAM", "MEA"];

  const slices = useMemo(
    () =>
      REGIONS.map((r) => {
        const rows = spreads.filter((s) => (s.region ?? "").toUpperCase() === r);
        const count = rows.length;
        const notional = rows.reduce((s, row) => s + (row.gain_eur ?? 0), 0);
        return { region: r, color: regionColor(r), count, notional };
      }),
    [spreads], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const total = slices.reduce(
    (s, sl) => s + (mode === "count" ? sl.count : sl.notional),
    0,
  );

  const CX = 60,
    CY = 60,
    R = 52,
    IR = 36;
  let cursor = 0;
  const paths = slices
    .map((sl) => {
      const val = mode === "count" ? sl.count : sl.notional;
      if (val <= 0 || total === 0) return null;
      const sweep = (val / total) * 360;
      const d = sectorPath(CX, CY, R, IR, cursor, sweep);
      cursor += sweep;
      return { ...sl, d, val };
    })
    .filter(Boolean) as Array<{
    region: string;
    color: string;
    count: number;
    notional: number;
    d: string;
    val: number;
  }>;

  return (
    <div className="card" style={{ padding: "14px 16px" }}>
      <div style={{ marginBottom: 10 }}>
        <span className="section-label">Region Breakdown</span>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <svg
          width={120}
          height={120}
          viewBox="0 0 120 120"
          style={{ flexShrink: 0 }}
        >
          {paths.length === 0 ? (
            <circle cx={CX} cy={CY} r={R} fill="var(--border-subtle)" />
          ) : (
            paths.map((sl) => (
              <path key={sl.region} d={sl.d} fill={sl.color}>
                <title>
                  {sl.region}:{" "}
                  {mode === "count"
                    ? sl.count
                    : `€${formatNumber(sl.notional, 0)}`}
                </title>
              </path>
            ))
          )}
        </svg>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 5,
            flex: 1,
          }}
        >
          {slices
            .filter((sl) => (mode === "count" ? sl.count > 0 : sl.notional > 0))
            .map((sl) => (
              <div
                key={sl.region}
                style={{ display: "flex", alignItems: "center", gap: 6, fontSize: "0.75rem" }}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    background: sl.color,
                    flexShrink: 0,
                  }}
                />
                <span style={{ color: "var(--text-secondary)", flex: 1 }}>
                  {sl.region}
                </span>
                <span
                  style={{
                    fontWeight: 600,
                    color: "var(--text-primary)",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {mode === "count"
                    ? sl.count
                    : `€${formatNumber(sl.notional, 0)}`}
                </span>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}
