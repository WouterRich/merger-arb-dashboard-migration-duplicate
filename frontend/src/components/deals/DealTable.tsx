import { useState, useMemo, useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import type { Deal, DealUpdate } from "../../types";
import { StatusBadge } from "../common";
import FilterDropdown from "../common/FilterDropdown";
import {
  formatDate,
  formatNumber,
  humanize,
  regionColor,
  authorityColor,
} from "../../utils/format";
import { DateInput, isoToDisplay, displayToIso } from "../common/DateInput";

/* ── Sort helpers ──────────────────────────────────────────────── */

type SortKey =
  | "status" | "target_ticker" | "target_company" | "acquirer_company"
  | "region" | "deal_currency" | "deal_type" | "deal_price"
  | "announcement_date" | "expected_close_date" | "spread_on_break"
  | "research_count" | "regulatory_count" | "risk_flag";

const RISK_ORDER: Record<string, number> = { green: 1, yellow: 2, red: 3 };
function riskSortVal(v: string | null) { return v ? (RISK_ORDER[v] ?? 99) : 0; }

type SortDir = "asc" | "desc";

function compare(a: unknown, b: unknown, dir: SortDir): number {
  const mult = dir === "asc" ? 1 : -1;
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === "number" && typeof b === "number") return (a - b) * mult;
  return String(a).localeCompare(String(b)) * mult;
}

/* ── Props ─────────────────────────────────────────────────────── */

interface DealTableProps {
  deals: Deal[];
  researchCounts: Map<number, number>;
  regulatoryAuthorities: Map<number, string[]>;
  onInlineUpdate: (dealId: number, patch: DealUpdate) => Promise<void>;
  onDelete: (dealId: number) => void;
  onEdit: (deal: Deal) => void;
}

/* ── Component ─────────────────────────────────────────────────── */

export default function DealTable({
  deals,
  researchCounts,
  regulatoryAuthorities,
  onInlineUpdate,
  onDelete,
  onEdit,
}: DealTableProps) {
  const navigate = useNavigate();
  const [sortKey, setSortKey] = useState<SortKey>("announcement_date");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  /* Inline editing state */
  const [editingCell, setEditingCell] = useState<{
    dealId: number;
    field: "expected_close_date" | "spread_on_break";
  } | null>(null);
  const [editValue, setEditValue] = useState("");

  /* ── Extract unique values for filters ─────────────────────── */
  const uniqueTickers = useMemo(() =>
    [...new Set(deals.map((d) => d.target_ticker || "—"))].sort(), [deals]);
  const uniqueStatuses = useMemo(() =>
    [...new Set(deals.map((d) => d.status || "—"))].sort(), [deals]);
  const uniqueTypes = useMemo(() =>
    [...new Set(deals.map((d) => humanize(d.deal_type)))].sort(), [deals]);
  const uniqueRegions = useMemo(() =>
    [...new Set(deals.map((d) => d.region || "—"))].sort(), [deals]);

  /* ── Filter state ──────────────────────────────────────────── */
  const [filterTicker, setFilterTicker] = useState<Set<string>>(() => new Set(uniqueTickers));
  const [filterStatus, setFilterStatus] = useState<Set<string>>(() => {
    const active = uniqueStatuses.filter((s) => s.toLowerCase() === "active");
    return new Set(active.length > 0 ? active : uniqueStatuses);
  });
  const [filterType, setFilterType] = useState<Set<string>>(() => new Set(uniqueTypes));
  const [filterRegion, setFilterRegion] = useState<Set<string>>(() => new Set(uniqueRegions));

  // Add new options when data changes
  useEffect(() => { setFilterTicker((prev) => { const next = new Set(prev); uniqueTickers.forEach(v => { if (!prev.has(v)) next.add(v); }); return next; }); }, [uniqueTickers]);
  useEffect(() => { setFilterType((prev) => { const next = new Set(prev); uniqueTypes.forEach(v => { if (!prev.has(v)) next.add(v); }); return next; }); }, [uniqueTypes]);
  useEffect(() => { setFilterRegion((prev) => { const next = new Set(prev); uniqueRegions.forEach(v => { if (!prev.has(v)) next.add(v); }); return next; }); }, [uniqueRegions]);

  /* ── Filter + sort ─────────────────────────────────────────── */
  const filtered = useMemo(() =>
    deals.filter((d) =>
      filterTicker.has(d.target_ticker || "—") &&
      filterStatus.has(d.status || "—") &&
      filterType.has(humanize(d.deal_type)) &&
      filterRegion.has(d.region || "—")
    ), [deals, filterTicker, filterStatus, filterType, filterRegion]);

  const handleSort = useCallback(
    (key: SortKey) => {
      if (sortKey === key) {
        setSortDir((d) => (d === "asc" ? "desc" : "asc"));
      } else {
        setSortKey(key);
        setSortDir("asc");
      }
    },
    [sortKey],
  );

  const sorted = useMemo(() => {
    const arr = [...filtered];
    arr.sort((a, b) => {
      let av: unknown;
      let bv: unknown;
      if (sortKey === "research_count") {
        av = researchCounts.get(a.id) ?? 0;
        bv = researchCounts.get(b.id) ?? 0;
      } else if (sortKey === "regulatory_count") {
        av = (regulatoryAuthorities.get(a.id) ?? []).length;
        bv = (regulatoryAuthorities.get(b.id) ?? []).length;
      } else if (sortKey === "risk_flag") {
        return (riskSortVal(a.risk_flag) - riskSortVal(b.risk_flag)) * (sortDir === "asc" ? 1 : -1);
      } else {
        av = a[sortKey as keyof Deal];
        bv = b[sortKey as keyof Deal];
      }
      return compare(av, bv, sortDir);
    });
    return arr;
  }, [filtered, sortKey, sortDir, researchCounts, regulatoryAuthorities]);

  /* Inline edit handlers */
  function startEdit(
    dealId: number,
    field: "expected_close_date" | "spread_on_break",
    currentValue: string | number | null,
  ) {
    setEditingCell({ dealId, field });
    if (field === "expected_close_date") {
      setEditValue(isoToDisplay(currentValue as string | null));
    } else {
      setEditValue(currentValue != null ? String(currentValue) : "");
    }
  }

  async function commitEdit() {
    if (!editingCell) return;
    const { dealId, field } = editingCell;

    let patch: DealUpdate;
    if (field === "expected_close_date") {
      const iso = displayToIso(editValue);
      patch = { expected_close_date: iso };
    } else {
      const num = parseFloat(editValue);
      patch = { spread_on_break: isNaN(num) ? null : num };
    }

    await onInlineUpdate(dealId, patch);
    setEditingCell(null);
    setEditValue("");
  }

  function cancelEdit() {
    setEditingCell(null);
    setEditValue("");
  }

  function cycleRiskFlag(deal: Deal) {
    const cycle: Record<string, string | null> = {
      "": "green", green: "yellow", yellow: "red", red: null,
    };
    const current = deal.risk_flag ?? "";
    const next = Object.prototype.hasOwnProperty.call(cycle, current)
      ? cycle[current]
      : "green";
    onInlineUpdate(deal.id, { risk_flag: next });
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") commitEdit();
    if (e.key === "Escape") cancelEdit();
  }

  /* Sort indicator */
  function SortIndicator({ col }: { col: SortKey }) {
    if (sortKey !== col) return <span className="sort-icon sort-icon--idle">{"⇅"}</span>;
    return <span className="sort-icon">{sortDir === "asc" ? "↑" : "↓"}</span>;
  }

  if (!deals || deals.length === 0) {
    return (
      <div className="empty-state">
        <p>No deals found. Add a deal to get started.</p>
      </div>
    );
  }

  return (
    <div>
      {/* ── Filter bar ────────────────────────────────────────── */}
      <div className="filter-bar">
        <FilterDropdown label="Ticker" options={uniqueTickers} selected={filterTicker} onChange={setFilterTicker} />
        <FilterDropdown label="Status" options={uniqueStatuses} selected={filterStatus} onChange={setFilterStatus} />
        <FilterDropdown label="Type" options={uniqueTypes} selected={filterType} onChange={setFilterType} />
        <FilterDropdown label="Region" options={uniqueRegions} selected={filterRegion} onChange={setFilterRegion} />
      </div>

      <div className="table-wrap">
        <table style={{ width: "100%", minWidth: 1000, tableLayout: "fixed" }}>
          <colgroup>
            <col style={{ width: "6%" }} />   {/* STATUS */}
            <col style={{ width: "3%" }} />   {/* RISK */}
            <col style={{ width: "6.5%" }} /> {/* TICKER */}
            <col style={{ width: "12%" }} />  {/* TARGET */}
            <col style={{ width: "10%" }} />  {/* ACQUIRER */}
            <col style={{ width: "5%" }} />   {/* REGION */}
            <col style={{ width: "5%" }} />   {/* TYPE */}
            <col style={{ width: "3.5%" }} /> {/* CCY */}
            <col style={{ width: "5%" }} />   {/* OFFER */}
            <col style={{ width: "7%" }} />   {/* ANNOUNCED */}
            <col style={{ width: "7%" }} />   {/* EXP CLOSE */}
            <col style={{ width: "6.5%" }} /> {/* SPREAD/BREAK */}
            <col style={{ width: "4%" }} />   {/* RESEARCH */}
            <col style={{ width: "8.5%" }} /> {/* REGULATORY */}
            <col style={{ width: "11%" }} />  {/* ACTIONS */}
          </colgroup>
          <thead>
            <tr>
              <th className="sortable" onClick={() => handleSort("status")}>
                Status <SortIndicator col="status" />
              </th>
              <th style={{ textAlign: "center", cursor: "pointer" }} onClick={() => handleSort("risk_flag")} title="Sort by risk flag">
                Risk <SortIndicator col="risk_flag" />
              </th>
              <th className="sortable" onClick={() => handleSort("target_ticker")}>
                Ticker <SortIndicator col="target_ticker" />
              </th>
              <th className="sortable" onClick={() => handleSort("target_company")}>
                Target <SortIndicator col="target_company" />
              </th>
              <th className="sortable" onClick={() => handleSort("acquirer_company")}>
                Acquirer <SortIndicator col="acquirer_company" />
              </th>
              <th className="sortable" onClick={() => handleSort("region")}>
                Region <SortIndicator col="region" />
              </th>
              <th className="sortable" onClick={() => handleSort("deal_type")}>
                Type <SortIndicator col="deal_type" />
              </th>
              <th className="sortable" onClick={() => handleSort("deal_currency")}>
                CCY <SortIndicator col="deal_currency" />
              </th>
              <th className="sortable num" onClick={() => handleSort("deal_price")}>
                Offer <SortIndicator col="deal_price" />
              </th>
              <th className="sortable" onClick={() => handleSort("announcement_date")}>
                Announced <SortIndicator col="announcement_date" />
              </th>
              <th className="sortable" onClick={() => handleSort("expected_close_date")}>
                Exp. Close <SortIndicator col="expected_close_date" />
              </th>
              <th className="sortable num" onClick={() => handleSort("spread_on_break")}>
                Spread/Break <SortIndicator col="spread_on_break" />
              </th>
              <th className="sortable num" onClick={() => handleSort("research_count")}>
                Research <SortIndicator col="research_count" />
              </th>
              <th className="sortable num" onClick={() => handleSort("regulatory_count")}>
                Regulatory <SortIndicator col="regulatory_count" />
              </th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 ? (
              <tr>
                <td colSpan={15} style={{ textAlign: "center", padding: "24px 0", color: "var(--text-muted)" }}>
                  No deals match the current filters.
                </td>
              </tr>
            ) : sorted.map((deal) => {
              const rc = researchCounts.get(deal.id) ?? 0;
              const regAuthorities = regulatoryAuthorities.get(deal.id) ?? [];
              const isEditingClose =
                editingCell?.dealId === deal.id &&
                editingCell.field === "expected_close_date";
              const isEditingBreak =
                editingCell?.dealId === deal.id &&
                editingCell.field === "spread_on_break";

              const regClr = regionColor(deal.region);

              return (
                <tr key={deal.id}>
                  <td>
                    <StatusBadge status={deal.status} />
                  </td>
                  <td
                    style={{ textAlign: "center", cursor: "pointer" }}
                    onClick={() => cycleRiskFlag(deal)}
                    title="Click to cycle risk flag (green → yellow → red → clear)"
                  >
                    {deal.risk_flag ? (
                      <span style={{
                        display: "inline-block",
                        width: 10,
                        height: 10,
                        borderRadius: "50%",
                        background:
                          deal.risk_flag === "green" ? "#2ea86f"
                          : deal.risk_flag === "yellow" ? "#f59e0b"
                          : "#ef4444",
                      }} />
                    ) : (
                      <span style={{
                        display: "inline-block",
                        width: 10,
                        height: 10,
                        borderRadius: "50%",
                        border: "1.5px solid var(--border)",
                      }} />
                    )}
                  </td>
                  <td>
                    <strong className="ticker-link"
                      onClick={() => navigate(`/deals/${deal.id}`, { state: { tab: "analysis" } })}>
                      {deal.target_ticker || "—"}
                    </strong>
                  </td>
                  <td>{deal.target_company}</td>
                  <td>{deal.acquirer_company || "—"}</td>
                  <td>
                    <span className="badge" style={{
                      color: regClr,
                      background: `color-mix(in srgb, ${regClr} 14%, transparent)`,
                    }}>
                      {deal.region}
                    </span>
                  </td>
                  <td>{humanize(deal.deal_type)}</td>
                  <td>{deal.deal_currency}</td>
                  <td className="num">{formatNumber(deal.deal_price, 2)}</td>
                  <td>{formatDate(deal.announcement_date)}</td>

                  {/* Inline-editable: Expected Close */}
                  <td
                    className="editable-cell"
                    onDoubleClick={() =>
                      startEdit(deal.id, "expected_close_date", deal.expected_close_date)
                    }
                  >
                    {isEditingClose ? (
                      <DateInput
                        className="inline-input"
                        value={editValue}
                        onChange={setEditValue}
                        onBlurCommit={commitEdit}
                        onKeyDown={handleKeyDown}
                        autoFocus
                      />
                    ) : (
                      <span className="editable-value" title="Double-click to edit">
                        {formatDate(deal.expected_close_date)}
                      </span>
                    )}
                  </td>

                  {/* Inline-editable: Spread/Break */}
                  <td
                    className="num editable-cell"
                    onDoubleClick={() =>
                      startEdit(deal.id, "spread_on_break", deal.spread_on_break)
                    }
                  >
                    {isEditingBreak ? (
                      <input
                        className="inline-input inline-input--num"
                        type="number"
                        step="0.01"
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onBlur={commitEdit}
                        onKeyDown={handleKeyDown}
                        autoFocus
                      />
                    ) : (
                      <span className="editable-value" title="Double-click to edit">
                        {formatNumber(deal.spread_on_break, 2)}
                      </span>
                    )}
                  </td>

                  <td className="num">{rc}</td>
                  <td>
                    {regAuthorities.length > 0 ? (
                      <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                        {regAuthorities.map((auth) => {
                          const clr = authorityColor(auth);
                          return (
                            <span
                              key={auth}
                              className="badge"
                              style={{
                                color: clr,
                                background: `color-mix(in srgb, ${clr} 14%, transparent)`,
                                fontSize: "0.65rem",
                              }}
                            >
                              {auth}
                            </span>
                          );
                        })}
                      </div>
                    ) : (
                      <span style={{ color: "var(--text-muted)" }}>—</span>
                    )}
                  </td>

                  {/* Actions */}
                  <td className="actions-cell">
                    <button className="btn-action btn-action--primary"
                      onClick={() => navigate(`/deals/${deal.id}`, { state: { tab: "research" } })}>
                      Research
                    </button>
                    <button className="btn-action"
                      onClick={() => { window.open(`/api/v1/export/${deal.id}`, "_blank"); }}>
                      Export
                    </button>
                    <button className="btn-action"
                      onClick={(e) => { e.stopPropagation(); onEdit(deal); }}>
                      Edit
                    </button>
                    <button className="btn-action btn-action--danger"
                      onClick={(e) => { e.stopPropagation(); onDelete(deal.id); }}>
                      Del
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
