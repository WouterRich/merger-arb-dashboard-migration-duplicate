import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import type {
  Deal,
  JurisdictionPreset,
  PhaseHistoryEntry,
  RegulatoryFiling,
  RegulatoryFilingCreate,
  RegulatoryFilingUpdate,
} from "../../types";
import { Modal, StatusBadge } from "../common";
import { DateInput } from "../common/DateInput";
import {
  authorityColor,
  daysUntil,
  displayToIso,
  formatDate,
  humanize,
  isoToDisplay,
} from "../../utils/format";

/* ── Phase history parsing ─────────────────────────────────────── */

function parseHistory(raw: string | null): PhaseHistoryEntry[] {
  if (!raw) return [];
  try {
    return JSON.parse(raw) as PhaseHistoryEntry[];
  } catch {
    return [];
  }
}

/* ── Sort helpers ──────────────────────────────────────────────── */

type SortKey = "deal" | "authority" | "deadline" | "status" | "filed";
type SortDir = "asc" | "desc";

function sortFilings(filings: RegulatoryFiling[], key: SortKey, dir: SortDir): RegulatoryFiling[] {
  const sorted = [...filings].sort((a, b) => {
    let cmp = 0;
    switch (key) {
      case "deal":
        cmp = (a.target_ticker || a.target_company || "").localeCompare(b.target_ticker || b.target_company || "");
        break;
      case "authority":
        cmp = a.authority.localeCompare(b.authority);
        break;
      case "deadline":
        cmp = (a.statutory_deadline || "9999").localeCompare(b.statutory_deadline || "9999");
        break;
      case "status":
        cmp = a.status.localeCompare(b.status);
        break;
      case "filed":
        cmp = (a.filing_date || "9999").localeCompare(b.filing_date || "9999");
        break;
    }
    return dir === "asc" ? cmp : -cmp;
  });
  return sorted;
}

/* ── Table view ────────────────────────────────────────────────── */

interface RegulatoryTableProps {
  filings: RegulatoryFiling[];
  presets: JurisdictionPreset[];
  viewMode: "table" | "grouped";
  onEdit: (filing: RegulatoryFiling) => void;
  onDelete: (filingId: number) => void;
  onAdd: () => void;
  onInlineDeadline: (filingId: number, deadlineIso: string | null) => void;
}

export function RegulatoryTable({
  filings,
  presets,
  viewMode,
  onEdit,
  onDelete,
  onAdd,
  onInlineDeadline,
}: RegulatoryTableProps) {
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>("deadline");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const navigate = useNavigate();

  const sorted = useMemo(() => sortFilings(filings, sortKey, sortDir), [filings, sortKey, sortDir]);

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  function sortIndicator(key: SortKey) {
    if (sortKey !== key) return "";
    return sortDir === "asc" ? " ↑" : " ↓";
  }

  if (filings.length === 0) {
    return (
      <div className="empty-state">
        <p>No regulatory filings tracked.</p>
        <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={onAdd}>
          + Add Filing
        </button>
      </div>
    );
  }

  if (viewMode === "grouped") {
    return (
      <GroupedView
        filings={sorted}
        presets={presets}
        expandedId={expandedId}
        onToggleHistory={(id) => setExpandedId(expandedId === id ? null : id)}
        onEdit={onEdit}
        onDelete={onDelete}
        onInlineDeadline={onInlineDeadline}
        onNavigate={(dealId) => navigate(`/deals/${dealId}`, { state: { tab: "regulatory" } })}
      />
    );
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th className="sortable-th" onClick={() => handleSort("deal")}>Deal{sortIndicator("deal")}</th>
            <th className="sortable-th" onClick={() => handleSort("authority")}>Authority{sortIndicator("authority")}</th>
            <th>Phase</th>
            <th className="sortable-th" onClick={() => handleSort("filed")}>Filed{sortIndicator("filed")}</th>
            <th className="sortable-th" onClick={() => handleSort("deadline")}>Deadline{sortIndicator("deadline")}</th>
            <th>Days</th>
            <th className="sortable-th" onClick={() => handleSort("status")}>Status{sortIndicator("status")}</th>
            <th>Outcome</th>
            <th>Case</th>
            <th style={{ width: 80 }} />
          </tr>
        </thead>
        <tbody>
          {sorted.map((f) => {
            const days = f.status === "completed" ? null : daysUntil(f.statutory_deadline);
            const history = parseHistory(f.phase_history);
            const priorCount = history.filter((h) => h.end_date).length;
            const isExpanded = expandedId === f.id;
            const color = authorityColor(f.authority);

            return (
              <TableRow
                key={f.id}
                filing={f}
                presets={presets}
                days={days}
                priorCount={priorCount}
                history={history}
                isExpanded={isExpanded}
                color={color}
                onToggleHistory={() => setExpandedId(isExpanded ? null : f.id)}
                onEdit={() => onEdit(f)}
                onDelete={() => onDelete(f.id)}
                onInlineDeadline={onInlineDeadline}
                onNavigate={() => navigate(`/deals/${f.deal_id}`, { state: { tab: "regulatory" } })}
              />
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ── Single table row ──────────────────────────────────────────── */

interface TableRowProps {
  filing: RegulatoryFiling;
  presets: JurisdictionPreset[];
  days: number | null;
  priorCount: number;
  history: PhaseHistoryEntry[];
  isExpanded: boolean;
  color: string;
  onToggleHistory: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onInlineDeadline: (filingId: number, deadlineIso: string | null) => void;
  onNavigate: () => void;
}

function TableRow({
  filing: f,
  presets,
  days,
  priorCount,
  history,
  isExpanded,
  color,
  onToggleHistory,
  onEdit,
  onDelete,
  onInlineDeadline,
  onNavigate,
}: TableRowProps) {
  const [editingDeadline, setEditingDeadline] = useState(false);
  const [deadlineVal, setDeadlineVal] = useState("");
  const preset = presets.find((p) => p.authority === f.authority);
  const phaseLabel = preset?.phases.find((p) => p.key === f.phase)?.label || humanize(f.phase || "—");
  const isCompleted = f.status === "completed";

  return (
    <>
      <tr style={{ opacity: isCompleted ? 0.6 : 1 }}>
        <td>
          <button
            className="reg-ticker-link"
            onClick={onNavigate}
            title={`Go to ${f.target_ticker || f.target_company} → Regulatory`}
          >
            {f.target_ticker || "—"}
          </button>
        </td>
        <td>
          <span
            className="badge"
            style={{
              color,
              background: `color-mix(in srgb, ${color} 14%, transparent)`,
            }}
          >
            {f.authority}
          </span>
        </td>
        <td>
          <span>{phaseLabel}</span>
          {priorCount > 0 && (
            <button
              className="reg-history-badge"
              onClick={onToggleHistory}
              title="Show phase history"
            >
              {priorCount} prior ›
            </button>
          )}
        </td>
        <td style={{ whiteSpace: "nowrap" }}>{formatDate(f.filing_date)}</td>
        <td
          className="editable-cell"
          style={{ whiteSpace: "nowrap" }}
          onDoubleClick={() => {
            setEditingDeadline(true);
            setDeadlineVal(isoToDisplay(f.statutory_deadline));
          }}
        >
          {editingDeadline ? (
            <DateInput
              className="inline-input"
              value={deadlineVal}
              onChange={setDeadlineVal}
              onBlurCommit={() => {
                onInlineDeadline(f.id, displayToIso(deadlineVal) || null);
                setEditingDeadline(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") { onInlineDeadline(f.id, displayToIso(deadlineVal) || null); setEditingDeadline(false); }
                if (e.key === "Escape") setEditingDeadline(false);
              }}
              autoFocus
            />
          ) : (
            <span className="editable-value">
              {formatDate(f.statutory_deadline)}
              {f.deadline_is_manual && (
                <span title="Manual override" style={{ marginLeft: 4, opacity: 0.5 }}>✎</span>
              )}
            </span>
          )}
        </td>
        <td>
          {days != null && (
            <span
              style={{
                color:
                  days <= 7
                    ? "var(--red)"
                    : days <= 30
                      ? "var(--yellow)"
                      : "var(--text-muted)",
                fontWeight: days <= 7 ? 600 : 400,
              }}
            >
              {days === 0 ? "Today" : `${days}d`}
            </span>
          )}
        </td>
        <td>
          <StatusBadge status={f.status} />
        </td>
        <td>{humanize(f.outcome)}</td>
        <td>
          {f.case_url ? (
            <a
              href={f.case_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-link"
              title={f.case_number || "Open case"}
            >
              {f.case_number || "Link"}
            </a>
          ) : f.case_number ? (
            <span className="text-muted" style={{ fontSize: "0.78rem" }}>
              {f.case_number}
            </span>
          ) : (
            "—"
          )}
        </td>
        <td style={{ whiteSpace: "nowrap" }}>
          <button className="btn-icon" onClick={onEdit} title="Edit">
            ✎
          </button>
          <button className="btn-icon" onClick={onDelete} title="Delete">
            ✕
          </button>
        </td>
      </tr>

      {/* Phase history expansion */}
      {isExpanded && history.length > 0 && (
        <tr className="reg-history-row">
          <td colSpan={10}>
            <div className="reg-history-timeline">
              {history.map((h, i) => (
                <div
                  key={i}
                  className={`reg-history-item ${!h.end_date ? "reg-history-item--current" : ""}`}
                >
                  <div className="reg-history-dot" />
                  <div className="reg-history-content">
                    <strong>{humanize(h.phase)}</strong>
                    <span className="text-muted" style={{ fontSize: "0.72rem" }}>
                      {formatDate(h.start_date)}
                      {h.end_date ? ` → ${formatDate(h.end_date)}` : " → Present"}
                    </span>
                    {h.deadline && (
                      <span className="text-muted" style={{ fontSize: "0.72rem" }}>
                        Deadline: {formatDate(h.deadline)}
                      </span>
                    )}
                    {h.outcome && h.outcome !== "pending" && (
                      <StatusBadge status={h.outcome} />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

/* ── Grouped deadline inline edit field ───────────────────────── */

function GroupedDeadlineField({
  filing: f,
  onInlineDeadline,
}: {
  filing: RegulatoryFiling;
  onInlineDeadline: (filingId: number, deadlineIso: string | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState("");

  return (
    <div className="reg-grouped-field">
      <span className="reg-grouped-label">Deadline</span>
      {editing ? (
        <DateInput
          className="inline-input"
          value={val}
          onChange={setVal}
          onBlurCommit={() => { onInlineDeadline(f.id, displayToIso(val) || null); setEditing(false); }}
          onKeyDown={(e) => {
            if (e.key === "Enter") { onInlineDeadline(f.id, displayToIso(val) || null); setEditing(false); }
            if (e.key === "Escape") setEditing(false);
          }}
          autoFocus
        />
      ) : (
        <span
          className="editable-value"
          style={{ cursor: "text" }}
          onDoubleClick={() => { setEditing(true); setVal(isoToDisplay(f.statutory_deadline)); }}
        >
          {formatDate(f.statutory_deadline)}
          {f.deadline_is_manual && <span style={{ marginLeft: 4, opacity: 0.5 }}>✎</span>}
        </span>
      )}
    </div>
  );
}

/* ── Grouped (deal-by-deal) view ──────────────────────────────── */

interface GroupedViewProps {
  filings: RegulatoryFiling[];
  presets: JurisdictionPreset[];
  expandedId: number | null;
  onToggleHistory: (id: number) => void;
  onEdit: (filing: RegulatoryFiling) => void;
  onDelete: (filingId: number) => void;
  onInlineDeadline: (filingId: number, deadlineIso: string | null) => void;
  onNavigate: (dealId: number) => void;
}

function GroupedView({
  filings,
  presets,
  expandedId,
  onToggleHistory,
  onEdit,
  onDelete,
  onInlineDeadline,
  onNavigate,
}: GroupedViewProps) {
  // Group filings by deal_id
  const groups = useMemo(() => {
    const map = new Map<number, { ticker: string; company: string; dealId: number; filings: RegulatoryFiling[] }>();
    for (const f of filings) {
      if (!map.has(f.deal_id)) {
        map.set(f.deal_id, {
          ticker: f.target_ticker || "",
          company: f.target_company || `Deal #${f.deal_id}`,
          dealId: f.deal_id,
          filings: [],
        });
      }
      map.get(f.deal_id)!.filings.push(f);
    }
    return Array.from(map.values()).sort((a, b) => a.ticker.localeCompare(b.ticker));
  }, [filings]);

  return (
    <div className="reg-grouped">
      {groups.map((group) => {
        const pendingCount = group.filings.filter((f) => f.status !== "completed").length;
        const completedCount = group.filings.filter((f) => f.status === "completed").length;

        return (
          <div key={group.dealId} className="reg-grouped-deal">
            {/* Deal header */}
            <div className="reg-grouped-header">
              <div className="reg-grouped-title">
                <button
                  className="reg-ticker-link"
                  style={{ fontSize: "0.92rem" }}
                  onClick={() => onNavigate(group.dealId)}
                  title={`Go to ${group.ticker || group.company} → Regulatory`}
                >
                  {group.ticker || "—"}
                </button>
                <span className="text-muted" style={{ fontSize: "0.78rem" }}>
                  {group.company}
                </span>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                {pendingCount > 0 && (
                  <span className="badge" style={{ color: "var(--yellow)", background: "var(--yellow-dim)" }}>
                    {pendingCount} pending
                  </span>
                )}
                {completedCount > 0 && (
                  <span className="badge" style={{ color: "var(--green)", background: "var(--green-dim)" }}>
                    {completedCount} done
                  </span>
                )}
              </div>
            </div>

            {/* Filing cards for this deal */}
            <div className="reg-grouped-filings">
              {group.filings.map((f) => {
                const color = authorityColor(f.authority);
                const preset = presets.find((p) => p.authority === f.authority);
                const phaseLabel = preset?.phases.find((p) => p.key === f.phase)?.label || humanize(f.phase || "—");
                const days = f.status === "completed" ? null : daysUntil(f.statutory_deadline);
                const history = parseHistory(f.phase_history);
                const priorCount = history.filter((h) => h.end_date).length;
                const isExpanded = expandedId === f.id;
                const isCompleted = f.status === "completed";

                return (
                  <div key={f.id} className={`reg-grouped-card ${isCompleted ? "reg-grouped-card--completed" : ""}`}>
                    <div className="reg-grouped-card-top">
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span
                          className="badge"
                          style={{
                            color,
                            background: `color-mix(in srgb, ${color} 14%, transparent)`,
                          }}
                        >
                          {f.authority}
                        </span>
                        <span style={{ fontSize: "0.78rem" }}>{phaseLabel}</span>
                        {priorCount > 0 && (
                          <button
                            className="reg-history-badge"
                            onClick={() => onToggleHistory(f.id)}
                          >
                            {priorCount} prior ›
                          </button>
                        )}
                      </div>
                      <div style={{ display: "flex", gap: 4, alignItems: "center" }}>
                        <StatusBadge status={f.status} />
                        <button className="btn-icon" onClick={() => onEdit(f)} title="Edit">✎</button>
                        <button className="btn-icon" onClick={() => onDelete(f.id)} title="Delete">✕</button>
                      </div>
                    </div>

                    <div className="reg-grouped-card-detail">
                      <div className="reg-grouped-field">
                        <span className="reg-grouped-label">Filed</span>
                        <span>{formatDate(f.filing_date)}</span>
                      </div>
                      <GroupedDeadlineField
                        filing={f}
                        onInlineDeadline={onInlineDeadline}
                      />
                      <div className="reg-grouped-field">
                        <span className="reg-grouped-label">Days</span>
                        <span style={{
                          color: days != null && days <= 7
                            ? "var(--red)"
                            : days != null && days <= 30
                              ? "var(--yellow)"
                              : "var(--text-muted)",
                          fontWeight: days != null && days <= 7 ? 600 : 400,
                        }}>
                          {days != null ? (days === 0 ? "Today" : `${days}d`) : "—"}
                        </span>
                      </div>
                      <div className="reg-grouped-field">
                        <span className="reg-grouped-label">Outcome</span>
                        <span>{humanize(f.outcome)}</span>
                      </div>
                      {f.case_number && (
                        <div className="reg-grouped-field">
                          <span className="reg-grouped-label">Case</span>
                          {f.case_url ? (
                            <a href={f.case_url} target="_blank" rel="noopener noreferrer" className="text-link">
                              {f.case_number}
                            </a>
                          ) : (
                            <span>{f.case_number}</span>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Inline phase history */}
                    {isExpanded && history.length > 0 && (
                      <div className="reg-history-timeline" style={{ marginTop: 8 }}>
                        {history.map((h, i) => (
                          <div
                            key={i}
                            className={`reg-history-item ${!h.end_date ? "reg-history-item--current" : ""}`}
                          >
                            <div className="reg-history-dot" />
                            <div className="reg-history-content">
                              <strong>{humanize(h.phase)}</strong>
                              <span className="text-muted" style={{ fontSize: "0.72rem" }}>
                                {formatDate(h.start_date)}
                                {h.end_date ? ` → ${formatDate(h.end_date)}` : " → Present"}
                              </span>
                              {h.deadline && (
                                <span className="text-muted" style={{ fontSize: "0.72rem" }}>
                                  Deadline: {formatDate(h.deadline)}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ── Filing form (create + edit) ──────────────────────────────── */

interface FilingFormProps {
  deals: Deal[];
  presets: JurisdictionPreset[];
  onSubmit: (data: RegulatoryFilingCreate) => Promise<void>;
  onUpdate?: (filingId: number, data: RegulatoryFilingUpdate) => Promise<void>;
  editFiling?: RegulatoryFiling | null;
  onClose: () => void;
}

export function FilingForm({
  deals,
  presets,
  onSubmit,
  onUpdate,
  editFiling,
  onClose,
}: FilingFormProps) {
  const isEdit = !!editFiling;

  const [dealId, setDealId] = useState<number | "">(editFiling?.deal_id ?? deals[0]?.id ?? "");
  const [authority, setAuthority] = useState(editFiling?.authority ?? "");
  const [phase, setPhase] = useState(editFiling?.phase ?? "");
  const [filingDateDisplay, setFilingDateDisplay] = useState(isoToDisplay(editFiling?.filing_date));
  const [startDateDisplay, setStartDateDisplay] = useState(isoToDisplay(editFiling?.phase_start_date));
  const [deadlineDisplay, setDeadlineDisplay] = useState(
    editFiling?.deadline_is_manual ? isoToDisplay(editFiling?.statutory_deadline) : "",
  );
  const [caseNumber, setCaseNumber] = useState(editFiling?.case_number ?? "");
  const [caseUrl, setCaseUrl] = useState(editFiling?.case_url ?? "");
  const [decisionDateDisplay, setDecisionDateDisplay] = useState(isoToDisplay(editFiling?.decision_date));
  const [notes, setNotes] = useState(editFiling?.notes ?? "");
  const [saving, setSaving] = useState(false);

  // Active preset phases
  const activePreset = useMemo(
    () => presets.find((p) => p.authority === authority),
    [presets, authority],
  );

  const phases = activePreset?.phases ?? [];

  // Auto-select first phase when authority changes (new filing only)
  useEffect(() => {
    if (!isEdit && phases.length > 0 && !phases.some((p) => p.key === phase)) {
      setPhase(phases[0].key);
    }
  }, [authority, phases, isEdit, phase]);

  // Compute preview deadline
  const previewDeadline = useMemo(() => {
    if (deadlineDisplay) return null;
    if (!authority || !phase) return null;
    const startIso = displayToIso(startDateDisplay) || displayToIso(filingDateDisplay);
    if (!startIso) return null;
    const preset = phases.find((p) => p.key === phase);
    if (!preset?.days) return null;
    const start = new Date(startIso + "T00:00:00");
    if (preset.working_days) {
      let added = 0;
      const d = new Date(start);
      while (added < preset.days) {
        d.setDate(d.getDate() + 1);
        if (d.getDay() !== 0 && d.getDay() !== 6) added++;
      }
      return d.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" });
    }
    start.setDate(start.getDate() + preset.days);
    return start.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" });
  }, [authority, phase, startDateDisplay, filingDateDisplay, deadlineDisplay, phases]);

  async function handleSubmit() {
    if (!authority.trim()) return;

    setSaving(true);
    const filingDate = displayToIso(filingDateDisplay);
    const startDate = displayToIso(startDateDisplay);
    const deadlineOverride = displayToIso(deadlineDisplay);
    const decisionDate = displayToIso(decisionDateDisplay);

    if (isEdit && onUpdate && editFiling) {
      await onUpdate(editFiling.id, {
        phase: phase || null,
        phase_start_date: startDate,
        deadline_override: deadlineOverride,
        case_number: caseNumber || null,
        case_url: caseUrl || null,
        decision_date: decisionDate,
        notes: notes || null,
      });
    } else {
      if (!dealId) { setSaving(false); return; }
      await onSubmit({
        deal_id: Number(dealId),
        authority,
        phase: phase || null,
        filing_date: filingDate,
        phase_start_date: startDate,
        deadline_override: deadlineOverride,
        case_number: caseNumber || null,
        case_url: caseUrl || null,
        decision_date: decisionDate,
        notes: notes || null,
      });
    }
    setSaving(false);
  }

  return (
    <Modal
      title={isEdit ? `Edit ${editFiling?.authority} Filing` : "Add Regulatory Filing"}
      onClose={onClose}
      maxWidth={720}
      actions={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={handleSubmit} disabled={saving}>
            {saving ? "Saving…" : isEdit ? "Save" : "Add Filing"}
          </button>
        </>
      }
    >
      <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", marginBottom: 12 }}>
        One filing per authority per deal. To update a phase (e.g. Phase I → Second Request),
        edit the existing filing.
      </div>

      {/* Row 1: Deal + Authority */}
      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group" style={{ flex: 1 }}>
          <label className="form-label">Deal *</label>
          <select
            className="form-select"
            value={dealId}
            onChange={(e) => setDealId(Number(e.target.value))}
            disabled={isEdit}
          >
            <option value="">Select deal…</option>
            {deals.map((d) => (
              <option key={d.id} value={d.id}>
                {d.target_ticker ? `${d.target_ticker} — ${d.target_company}` : d.target_company}
              </option>
            ))}
          </select>
        </div>
        <div className="form-group" style={{ flex: 1 }}>
          <label className="form-label">Authority *</label>
          <select
            className="form-select"
            value={authority}
            onChange={(e) => setAuthority(e.target.value)}
            disabled={isEdit}
          >
            <option value="">Select…</option>
            {presets.map((p) => (
              <option key={p.authority} value={p.authority}>
                {p.authority} — {p.jurisdiction}
              </option>
            ))}
          </select>
          {activePreset && (
            <div style={{ fontSize: "0.68rem", color: "var(--text-muted)", marginTop: 2 }}>
              {activePreset.description}
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Phase + Filing Date */}
      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group" style={{ flex: 1 }}>
          <label className="form-label">Phase</label>
          <select
            className="form-select"
            value={phase}
            onChange={(e) => setPhase(e.target.value)}
          >
            {phases.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div className="form-group" style={{ flex: 1 }}>
          <label className="form-label">Filing Date</label>
          <DateInput value={filingDateDisplay} onChange={setFilingDateDisplay} />
        </div>
      </div>

      {/* Row 3: Start Date + Deadline Override */}
      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group" style={{ flex: 1 }}>
          <label className="form-label">Phase Start Date</label>
          <DateInput value={startDateDisplay} onChange={setStartDateDisplay} />
          <div style={{ fontSize: "0.68rem", color: "var(--text-muted)", marginTop: 2 }}>
            Defaults to filing date
          </div>
        </div>
        <div className="form-group" style={{ flex: 1 }}>
          <label className="form-label">Deadline Override</label>
          <DateInput value={deadlineDisplay} onChange={setDeadlineDisplay} />
          <div style={{ fontSize: "0.68rem", color: "var(--text-muted)", marginTop: 2 }}>
            {deadlineDisplay
              ? "Manual override active"
              : previewDeadline
                ? `Auto-computed: ${previewDeadline}`
                : "Blank = auto-compute from authority rules"}
          </div>
        </div>
      </div>

      {/* Row 4: Case Number + Case URL */}
      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group" style={{ flex: 1 }}>
          <label className="form-label">Case Number</label>
          <input
            className="form-input"
            value={caseNumber}
            onChange={(e) => setCaseNumber(e.target.value)}
            placeholder="Optional"
          />
        </div>
        <div className="form-group" style={{ flex: 1 }}>
          <label className="form-label">Case URL</label>
          <input
            className="form-input"
            value={caseUrl}
            onChange={(e) => setCaseUrl(e.target.value)}
            placeholder="https://..."
          />
        </div>
      </div>

      {/* Row 5: Decision Date + Notes */}
      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group" style={{ flex: 1 }}>
          <label className="form-label">Decision Date</label>
          <DateInput value={decisionDateDisplay} onChange={setDecisionDateDisplay} />
        </div>
        <div className="form-group" style={{ flex: 2 }}>
          <label className="form-label">Notes</label>
          <input
            className="form-input"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional notes"
          />
        </div>
      </div>
    </Modal>
  );
}
