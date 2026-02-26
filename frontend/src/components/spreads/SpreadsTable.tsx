import { useState, useMemo, useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import type { DealUpdate, SparklinePoint, SpreadRow, SpreadsTotals } from "../../types";
import { getSparkline } from "../../api/spreads";
import { StatusBadge } from "../common";
import FilterDropdown from "../common/FilterDropdown";
import {
  formatNumber,
  formatPct,
  formatInt,
  formatDate,
  spreadColor,
  regionColor,
  humanize,
} from "../../utils/format";
import { DateInput, isoToDisplay, displayToIso } from "../common/DateInput";

/* ── Sort helpers ────────────────────────────────────────────── */

type SortKey =
  | "status" | "target_ticker" | "region" | "deal_type"
  | "deal_currency" | "target_px" | "acquirer_px" | "deal_value"
  | "gross_spread" | "gross_pct" | "ann_gross" | "net_spread"
  | "net_pct" | "ann_net" | "spread_on_break" | "down_pct"
  | "impl_prob" | "announcement_date" | "expected_close_date"
  | "days" | "max_shares" | "gain_eur" | "scaling" | "px_date" | "risk_flag";

const RISK_ORDER: Record<string, number> = { green: 1, yellow: 2, red: 3 };
function riskSortVal(v: string | null) { return v ? (RISK_ORDER[v] ?? 99) : 0; }

type SortDir = "asc" | "desc";

function cmp(a: unknown, b: unknown, dir: SortDir): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === "string" && typeof b === "string")
    return dir === "asc" ? a.localeCompare(b) : b.localeCompare(a);
  const na = Number(a), nb = Number(b);
  return dir === "asc" ? na - nb : nb - na;
}

/* ── Inline edit cell types ──────────────────────────────────── */

type EditCell =
  | { type: "target_px"; dealId: number }
  | { type: "acquirer_px"; dealId: number }
  | { type: "expected_close_date"; dealId: number }
  | { type: "spread_on_break"; dealId: number }
  | { type: "scaling"; dealId: number }
  | null;

/* ── Compute totals from filtered rows ───────────────────────── */

function computeTotals(rows: SpreadRow[]): SpreadsTotals {
  let gainEur = 0;
  let riskEur = 0;
  let count = 0;
  let sumGrossPct = 0; let nGrossPct = 0;
  let sumAnnGross = 0; let nAnnGross = 0;
  let sumNetPct = 0;   let nNetPct = 0;
  let weightedAnnNet = 0; let weightSum = 0;
  let sumImplProb = 0; let nImplProb = 0;
  let sumDays = 0;     let nDays = 0;

  for (const r of rows) {
    if (r.target_px == null) continue;
    count++;
    if (r.gain_eur != null) { gainEur += r.gain_eur; }
    if (r.risk_eur != null) { riskEur += r.risk_eur; }
    if (r.gross_pct != null) { sumGrossPct += r.gross_pct; nGrossPct++; }
    if (r.ann_gross != null) { sumAnnGross += r.ann_gross; nAnnGross++; }
    if (r.net_pct != null) { sumNetPct += r.net_pct; nNetPct++; }
    if (r.ann_net != null && r.gain_eur != null) {
      weightedAnnNet += r.ann_net * Math.abs(r.gain_eur);
      weightSum += Math.abs(r.gain_eur);
    }
    if (r.impl_prob != null) { sumImplProb += r.impl_prob; nImplProb++; }
    if (r.days != null) { sumDays += r.days; nDays++; }
  }

  return {
    gain_eur: Math.round(gainEur * 100) / 100,
    risk_eur: Math.round(riskEur * 100) / 100,
    count,
    avg_gross_pct: nGrossPct ? Math.round((sumGrossPct / nGrossPct) * 100) / 100 : null,
    avg_ann_gross: nAnnGross ? Math.round((sumAnnGross / nAnnGross) * 100) / 100 : null,
    avg_net_pct: nNetPct ? Math.round((sumNetPct / nNetPct) * 100) / 100 : null,
    avg_ann_net: weightSum > 0 ? Math.round((weightedAnnNet / weightSum) * 100) / 100 : null,
    avg_impl_prob: nImplProb ? Math.round((sumImplProb / nImplProb) * 10) / 10 : null,
    avg_days: nDays ? Math.round(sumDays / nDays) : null,
  };
}

/* ── Props ───────────────────────────────────────────────────── */

interface SpreadsTableProps {
  spreads: SpreadRow[];
  totals: SpreadsTotals;
  onQuickEdit: (dealId: number, field: string, value: string | null) => void;
  onPriceSubmit: (dealId: number, targetPx: number | null, acquirerPx: number | null) => void;
  onEditTerms: (dealId: number) => void;
  onDealUpdate: (dealId: number, patch: DealUpdate) => void;
}

/* ── Component ───────────────────────────────────────────────── */

export default function SpreadsTable({
  spreads,
  totals: _backendTotals,
  onQuickEdit,
  onPriceSubmit,
  onEditTerms,
  onDealUpdate,
}: SpreadsTableProps) {
  const navigate = useNavigate();
  const [sortKey, setSortKey] = useState<SortKey>("target_ticker");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [editing, setEditing] = useState<EditCell>(null);
  const [editValue, setEditValue] = useState("");

  /* ── Extract unique values for each filter ─────────────────── */
  const uniqueTickers = useMemo(() =>
    [...new Set(spreads.map((r) => r.target_ticker || "—"))].sort(), [spreads]);
  const uniqueStatuses = useMemo(() =>
    [...new Set(spreads.map((r) => r.status || "—"))].sort(), [spreads]);
  const uniqueTypes = useMemo(() =>
    [...new Set(spreads.map((r) => humanize(r.deal_type)))].sort(), [spreads]);
  const uniqueRegions = useMemo(() =>
    [...new Set(spreads.map((r) => r.region || "—"))].sort(), [spreads]);

  /* ── Filter state — default all selected except status=active only ── */
  const [filterTicker, setFilterTicker] = useState<Set<string>>(() => new Set(uniqueTickers));
  const [filterStatus, setFilterStatus] = useState<Set<string>>(() => {
    const active = uniqueStatuses.filter((s) => s.toLowerCase() === "active");
    return new Set(active.length > 0 ? active : uniqueStatuses);
  });
  const [filterType, setFilterType] = useState<Set<string>>(() => new Set(uniqueTypes));
  const [filterRegion, setFilterRegion] = useState<Set<string>>(() => new Set(uniqueRegions));

  // Add new options when data changes, but don't reset user's selections
  useEffect(() => { setFilterTicker((prev) => { const full = new Set(uniqueTickers); if (prev.size === 0) return full; const next = new Set(prev); uniqueTickers.forEach(v => { if (!prev.has(v)) next.add(v); }); return next; }); }, [uniqueTickers]);
  useEffect(() => { setFilterType((prev) => { const full = new Set(uniqueTypes); if (prev.size === 0) return full; const next = new Set(prev); uniqueTypes.forEach(v => { if (!prev.has(v)) next.add(v); }); return next; }); }, [uniqueTypes]);
  useEffect(() => { setFilterRegion((prev) => { const full = new Set(uniqueRegions); if (prev.size === 0) return full; const next = new Set(prev); uniqueRegions.forEach(v => { if (!prev.has(v)) next.add(v); }); return next; }); }, [uniqueRegions]);

  /* ── Filter + sort ─────────────────────────────────────────── */
  const filtered = useMemo(() =>
    spreads.filter((r) =>
      filterTicker.has(r.target_ticker || "—") &&
      filterStatus.has(r.status || "—") &&
      filterType.has(humanize(r.deal_type)) &&
      filterRegion.has(r.region || "—")
    ), [spreads, filterTicker, filterStatus, filterType, filterRegion]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    if (sortKey === "risk_flag") {
      arr.sort((a, b) => {
        const diff = riskSortVal(a.risk_flag) - riskSortVal(b.risk_flag);
        return sortDir === "asc" ? diff : -diff;
      });
    } else {
      arr.sort((a, b) =>
        cmp((a as Record<string, unknown>)[sortKey],
            (b as Record<string, unknown>)[sortKey], sortDir));
    }
    return arr;
  }, [filtered, sortKey, sortDir]);

  /* ── Compute totals from filtered rows ─────────────────────── */
  const totals = useMemo(() => computeTotals(filtered), [filtered]);

  function handleSort(col: SortKey) {
    if (sortKey === col) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(col); setSortDir("desc"); }
  }

  /* -- Inline edit helpers -- */

  const startEdit = useCallback(
    (cell: NonNullable<EditCell>, initialValue: string) => {
      setEditing(cell);
      setEditValue(initialValue);
    }, []);

  const cancelEdit = useCallback(() => {
    setEditing(null);
    setEditValue("");
  }, []);

  const commitEdit = useCallback(() => {
    if (!editing) return;
    const { type, dealId } = editing;
    const val = editValue.trim();
    const row = spreads.find((r) => r.deal_id === dealId);

    if (type === "target_px") {
      const num = parseFloat(val);
      if (!isNaN(num) && num > 0) {
        if (!row?.px_date) {
          onPriceSubmit(dealId, num, row?.acquirer_px ?? null);
        } else {
          onQuickEdit(dealId, "price_override_target", String(num));
        }
      }
    } else if (type === "acquirer_px") {
      const num = parseFloat(val);
      if (!isNaN(num) && num > 0) {
        if (!row?.px_date) {
          onPriceSubmit(dealId, row?.target_px ?? null, num);
        } else {
          onQuickEdit(dealId, "price_override_acquirer", String(num));
        }
      }
    } else if (type === "expected_close_date") {
      const iso = displayToIso(val);
      if (iso) onQuickEdit(dealId, "expected_close_date", iso);
    } else if (type === "spread_on_break") {
      const num = parseFloat(val);
      if (!isNaN(num)) onQuickEdit(dealId, "spread_on_break", String(num));
    } else if (type === "scaling") {
      const num = parseFloat(val);
      if (!isNaN(num)) onQuickEdit(dealId, "scaling", String(num));
    }

    cancelEdit();
  }, [editing, editValue, spreads, onQuickEdit, onPriceSubmit, cancelEdit]);

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") commitEdit();
    if (e.key === "Escape") cancelEdit();
  }

  function isEditingCell(type: string, dealId: number) {
    return editing?.type === type && editing?.dealId === dealId;
  }

  /* -- Risk flag cycle -- */

  function cycleRiskFlag(row: SpreadRow) {
    const cycle: Record<string, string | null> = {
      "": "green", green: "yellow", yellow: "red", red: null,
    };
    const current = row.risk_flag ?? "";
    const next = Object.prototype.hasOwnProperty.call(cycle, current) ? cycle[current] : "green";
    onDealUpdate(row.deal_id, { risk_flag: next });
  }

  /* -- Sort indicator -- */

  function SortInd({ col }: { col: SortKey }) {
    if (sortKey !== col)
      return <span className="sort-icon sort-icon--idle">{"⇅"}</span>;
    return <span className="sort-icon">{sortDir === "asc" ? "↑" : "↓"}</span>;
  }

  function TH({ col, label, numeric }: { col: SortKey; label: string; numeric?: boolean }) {
    return (
      <th className={`sortable ${numeric ? "num" : ""}`} onClick={() => handleSort(col)}>
        {label} <SortInd col={col} />
      </th>
    );
  }

  const dealsWithPrices = filtered.filter((r) => r.target_px != null).length;

  if (spreads.length === 0) {
    return (
      <div className="empty-state">
        <p>No spread terms configured. Add terms to active deals first.</p>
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

      {/* ── Table ─────────────────────────────────────────────── */}
      <div className="table-wrap" style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", minWidth: 1910, tableLayout: "fixed" }}>
          {/* Fixed column widths — sum = 1910px — guarantees tfoot alignment */}
          <colgroup>
            <col style={{ width: 68 }} />{/* STATUS */}
            <col style={{ width: 40 }} />{/* RISK */}
            <col style={{ width: 125 }} />{/* TICKER */}
            <col style={{ width: 55 }} />{/* REGION */}
            <col style={{ width: 60 }} />{/* TYPE */}
            <col style={{ width: 48 }} />{/* CCY */}
            <col style={{ width: 75 }} />{/* TGT PX */}
            <col style={{ width: 75 }} />{/* ACQ PX */}
            <col style={{ width: 85 }} />{/* DEAL VAL */}
            <col style={{ width: 68 }} />{/* GROSS */}
            <col style={{ width: 74 }} />{/* GROSS % */}
            <col style={{ width: 74 }} />{/* ANN G% */}
            <col style={{ width: 70 }} />{/* TREND */}
            <col style={{ width: 64 }} />{/* NET */}
            <col style={{ width: 70 }} />{/* NET % */}
            <col style={{ width: 70 }} />{/* ANN N% */}
            <col style={{ width: 68 }} />{/* BREAK */}
            <col style={{ width: 70 }} />{/* DOWN % */}
            <col style={{ width: 64 }} />{/* PROB % */}
            <col style={{ width: 90 }} />{/* ANN DATE */}
            <col style={{ width: 90 }} />{/* EXP CLOSE */}
            <col style={{ width: 54 }} />{/* DAYS */}
            <col style={{ width: 78 }} />{/* MAX SH. */}
            <col style={{ width: 85 }} />{/* GAIN € */}
            <col style={{ width: 48 }} />{/* SC% */}
            <col style={{ width: 90 }} />{/* PX DATE */}
            <col style={{ width: 52 }} />{/* EDIT */}
          </colgroup>
          <thead>
            <tr>
              <TH col="status" label="Status" />
              <TH col="risk_flag" label="Risk" />
              <TH col="target_ticker" label="Ticker" />
              <TH col="region" label="Region" />
              <TH col="deal_type" label="Type" />
              <TH col="deal_currency" label="CCY" />
              <TH col="target_px" label="Tgt Px" numeric />
              <TH col="acquirer_px" label="Acq Px" numeric />
              <TH col="deal_value" label="Deal Val" numeric />
              <TH col="gross_spread" label="Gross" numeric />
              <TH col="gross_pct" label="Gross %" numeric />
              <TH col="ann_gross" label="Ann G%" numeric />
              <th style={{ fontSize: "0.7rem", color: "var(--text-muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Trend</th>
              <TH col="net_spread" label="Net" numeric />
              <TH col="net_pct" label="Net %" numeric />
              <TH col="ann_net" label="Ann N%" numeric />
              <TH col="spread_on_break" label="Break" numeric />
              <TH col="down_pct" label="Down %" numeric />
              <TH col="impl_prob" label="Prob %" numeric />
              <TH col="announcement_date" label="Ann Date" />
              <TH col="expected_close_date" label="Exp Close" />
              <TH col="days" label="Days" numeric />
              <TH col="max_shares" label="Max Sh." numeric />
              <TH col="gain_eur" label="Gain &#8364;" numeric />
              <TH col="scaling" label="Sc%" numeric />
              <TH col="px_date" label="Px Date" />
              <th style={{ width: 40 }}></th>
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 ? (
              <tr>
                <td colSpan={27} style={{ textAlign: "center", padding: "24px 0", color: "var(--text-muted)" }}>
                  No deals match the current filters.
                </td>
              </tr>
            ) : sorted.map((row) => {
              const hasPrices = row.target_px != null;
              const noPricesYet = !row.px_date && !row.using_override_target;

              return (
                <tr key={row.deal_id} style={{ opacity: hasPrices ? 1 : 0.5 }}>
                  {/* 1 Status */}
                  <td>
                    {row.status ? <StatusBadge status={row.status} /> : "—"}
                  </td>

                  {/* 2 Risk */}
                  <td
                    style={{ textAlign: "center", cursor: "pointer" }}
                    onClick={() => cycleRiskFlag(row)}
                    title="Click to cycle risk flag"
                  >
                    {row.risk_flag ? (
                      <span style={{
                        display: "inline-block", width: 10, height: 10, borderRadius: "50%",
                        background: row.risk_flag === "green" ? "#2ea86f"
                          : row.risk_flag === "yellow" ? "#f59e0b"
                          : "#ef4444",
                      }} />
                    ) : (
                      <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: "50%", border: "1.5px solid var(--border)" }} />
                    )}
                  </td>

                  {/* 3 Ticker */}
                  <td>
                    <strong
                      className="ticker-link"
                      onClick={() =>
                        navigate(`/deals/${row.deal_id}`, { state: { tab: "analysis" } })
                      }
                    >
                      {row.target_ticker || "—"}
                    </strong>
                  </td>

                  {/* 3 Region */}
                  <td>
                    {row.region ? (
                      <span className="badge" style={{
                        color: regionColor(row.region),
                        background: `color-mix(in srgb, ${regionColor(row.region)} 14%, transparent)`,
                      }}>
                        {row.region}
                      </span>
                    ) : "—"}
                  </td>
                  {/* 4 Type */}
                  <td>{humanize(row.deal_type)}</td>
                  {/* 5 CCY */}
                  <td>{row.deal_currency || "—"}</td>

                  {/* 6 Tgt Px */}
                  <td
                    className={`num editable-cell${row.using_override_target ? " cell-overridden" : ""}`}
                    onDoubleClick={() =>
                      startEdit(
                        { type: "target_px", dealId: row.deal_id },
                        row.target_px != null ? String(row.target_px) : "",
                      )
                    }
                  >
                    {isEditingCell("target_px", row.deal_id) ? (
                      <input className="inline-input inline-input--num" type="number" step="0.01"
                        value={editValue} onChange={(e) => setEditValue(e.target.value)}
                        onBlur={commitEdit} onKeyDown={handleKeyDown} autoFocus />
                    ) : noPricesYet ? (
                      <span className="enter-price-link"
                        onClick={() => startEdit({ type: "target_px", dealId: row.deal_id }, "")}>
                        enter price
                      </span>
                    ) : (
                      <span className="editable-value">
                        {formatNumber(row.target_px, 2)}
                        {row.using_override_target && row.px_date && (
                          <button className="reset-btn" title="Reset to market price"
                            onClick={(e) => { e.stopPropagation(); onQuickEdit(row.deal_id, "reset_target", null); }}>
                            {"↺"}
                          </button>
                        )}
                      </span>
                    )}
                  </td>

                  {/* 7 Acq Px */}
                  <td
                    className={`num editable-cell${row.using_override_acquirer ? " cell-overridden" : ""}`}
                    onDoubleClick={() =>
                      startEdit(
                        { type: "acquirer_px", dealId: row.deal_id },
                        row.acquirer_px != null ? String(row.acquirer_px) : "",
                      )
                    }
                  >
                    {isEditingCell("acquirer_px", row.deal_id) ? (
                      <input className="inline-input inline-input--num" type="number" step="0.01"
                        value={editValue} onChange={(e) => setEditValue(e.target.value)}
                        onBlur={commitEdit} onKeyDown={handleKeyDown} autoFocus />
                    ) : row.deal_type === "cash" ? (
                      <span className="text-muted">{"—"}</span>
                    ) : noPricesYet ? (
                      <span className="enter-price-link"
                        onClick={() => startEdit({ type: "acquirer_px", dealId: row.deal_id }, "")}>
                        enter price
                      </span>
                    ) : (
                      <span className="editable-value">
                        {formatNumber(row.acquirer_px, 2)}
                        {row.using_override_acquirer && row.px_date && (
                          <button className="reset-btn" title="Reset to market price"
                            onClick={(e) => { e.stopPropagation(); onQuickEdit(row.deal_id, "reset_acquirer", null); }}>
                            {"↺"}
                          </button>
                        )}
                      </span>
                    )}
                  </td>

                  {/* 8–14 Spread values */}
                  <td className="num">{formatNumber(row.deal_value, 2)}</td>
                  <td className="num" style={{ color: spreadColor(row.gross_spread) }}>{formatNumber(row.gross_spread, 2)}</td>
                  <td className="num" style={{ color: spreadColor(row.gross_pct) }}>{formatPct(row.gross_pct)}</td>
                  <td className="num" style={{ color: spreadColor(row.ann_gross), fontWeight: 600 }}>{formatPct(row.ann_gross)}</td>
                  <SparklineCell dealId={row.deal_id} />
                  <td className="num" style={{ color: spreadColor(row.net_spread) }}>{formatNumber(row.net_spread, 2)}</td>
                  <td className="num" style={{ color: spreadColor(row.net_pct) }}>{formatPct(row.net_pct)}</td>
                  <td className="num" style={{ color: spreadColor(row.ann_net), fontWeight: 600 }}>{formatPct(row.ann_net)}</td>

                  {/* 15 Break */}
                  <td className="num editable-cell"
                    onDoubleClick={() =>
                      startEdit({ type: "spread_on_break", dealId: row.deal_id },
                        row.spread_on_break != null ? String(row.spread_on_break) : "")
                    }
                  >
                    {isEditingCell("spread_on_break", row.deal_id) ? (
                      <input className="inline-input inline-input--num" type="number" step="0.01"
                        value={editValue} onChange={(e) => setEditValue(e.target.value)}
                        onBlur={commitEdit} onKeyDown={handleKeyDown} autoFocus />
                    ) : (
                      <span className="editable-value">{formatNumber(row.spread_on_break, 2)}</span>
                    )}
                  </td>

                  {/* 16–17 */}
                  <td className="num" style={{ color: row.down_pct != null ? "var(--red)" : undefined }}>{formatPct(row.down_pct)}</td>
                  <td className="num">{row.impl_prob != null ? `${row.impl_prob.toFixed(1)}%` : "—"}</td>

                  {/* 18 Ann Date */}
                  <td>{formatDate(row.announcement_date)}</td>

                  {/* 19 Exp Close */}
                  <td className="editable-cell"
                    onDoubleClick={() =>
                      startEdit({ type: "expected_close_date", dealId: row.deal_id },
                        isoToDisplay(row.expected_close_date))
                    }
                  >
                    {isEditingCell("expected_close_date", row.deal_id) ? (
                      <DateInput
                        className="inline-input"
                        value={editValue}
                        onChange={setEditValue}
                        onBlurCommit={commitEdit}
                        onKeyDown={handleKeyDown}
                        autoFocus
                      />
                    ) : (
                      <span className="editable-value">{formatDate(row.expected_close_date)}</span>
                    )}
                  </td>

                  {/* 20–26 */}
                  <td className="num">{row.days ?? "—"}</td>
                  <td className="num">{formatInt(row.max_shares)}</td>
                  <td className="num" style={{ color: spreadColor(row.gain_eur), fontWeight: 600 }}>{formatNumber(row.gain_eur, 0)}</td>
                  <td className="num editable-cell"
                    onDoubleClick={() =>
                      startEdit({ type: "scaling", dealId: row.deal_id },
                        row.scaling != null ? String(row.scaling) : "")
                    }
                  >
                    {isEditingCell("scaling", row.deal_id) ? (
                      <input className="inline-input inline-input--num" type="number" step="1"
                        value={editValue} onChange={(e) => setEditValue(e.target.value)}
                        onBlur={commitEdit} onKeyDown={handleKeyDown} autoFocus />
                    ) : (
                      <span className="editable-value">{row.scaling}%</span>
                    )}
                  </td>
                  <td>{formatDate(row.px_date)}</td>
                  <td>
                    <button className="btn-action"
                      onClick={(e) => { e.stopPropagation(); onEditTerms(row.deal_id); }}>
                      Edit
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>

          {/* ── Totals footer ─────────────────────────────────── */}
          <tfoot>
            <tr className="spreads-totals-row">
              <td></td>
              <td></td>
              <td>Opp. Set ({dealsWithPrices} deals)</td>
              <td></td>
              <td></td>
              <td></td>
              <td></td>
              <td></td>
              <td></td>
              <td></td>
              <td className="num">{totals.avg_gross_pct != null ? formatPct(totals.avg_gross_pct) : "—"}</td>
              <td className="num">{totals.avg_ann_gross != null ? formatPct(totals.avg_ann_gross) : "—"}</td>
              <td></td>{/* TREND */}
              <td></td>
              <td className="num">{totals.avg_net_pct != null ? formatPct(totals.avg_net_pct) : "—"}</td>
              <td className="num">{totals.avg_ann_net != null ? formatPct(totals.avg_ann_net) : "—"}</td>
              <td></td>
              <td></td>
              <td className="num">{totals.avg_impl_prob != null ? `${totals.avg_impl_prob.toFixed(1)}%` : "—"}</td>
              <td></td>
              <td></td>
              <td className="num">{totals.avg_days != null ? Math.round(totals.avg_days) : "—"}</td>
              <td></td>
              <td className="num" style={{ color: spreadColor(totals.gain_eur), fontWeight: 700 }}>{formatNumber(totals.gain_eur, 0)}</td>
              <td></td>
              <td></td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

/* ── Sparkline cell ──────────────────────────────────────────────── */

function SparklineCell({ dealId }: { dealId: number }) {
  const [points, setPoints] = useState<SparklinePoint[]>([]);

  useEffect(() => {
    getSparkline(dealId, 30).then(setPoints).catch(() => {});
  }, [dealId]);

  const values = points
    .map((p) => p.ann_gross)
    .filter((v): v is number => v != null);

  if (values.length < 2) {
    return <td style={{ padding: "4px 6px" }} />;
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const W = 64, H = 22;
  const pts = values
    .map((v, i) => `${(i / (values.length - 1)) * W},${H - ((v - min) / range) * (H - 2) - 1}`)
    .join(" ");

  const lastVal = values[values.length - 1];
  const firstVal = values[0];
  const color = lastVal > firstVal ? "#2ea86f" : lastVal < firstVal ? "#ef4444" : "var(--text-muted)";

  return (
    <td style={{ padding: "4px 6px" }}>
      <svg width={W} height={H} style={{ display: "block" }}>
        <polyline
          points={pts}
          fill="none"
          stroke={color}
          strokeWidth={1.5}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
    </td>
  );
}
