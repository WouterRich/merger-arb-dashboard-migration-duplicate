import { useState } from "react";
import type {
  Deal,
  RegulatoryFiling,
  RegulatoryFilingCreate,
} from "../../types";
import { Modal, StatusBadge } from "../common";
import { daysUntil, formatDate, humanize } from "../../utils/format";

/* ── Regulatory table ──────────────────────────────────────────── */

interface RegulatoryTableProps {
  filings: RegulatoryFiling[];
  onDelete: (filingId: number) => void;
  onAdd: () => void;
}

export function RegulatoryTable({
  filings,
  onDelete,
  onAdd,
}: RegulatoryTableProps) {
  if (filings.length === 0) {
    return (
      <div className="empty-state">
        <p>No regulatory filings tracked.</p>
        <button
          className="btn btn-primary"
          style={{ marginTop: 12 }}
          onClick={onAdd}
        >
          + Add Filing
        </button>
      </div>
    );
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Ticker</th>
            <th>Jurisdiction</th>
            <th>Authority</th>
            <th>Phase</th>
            <th>Deadline</th>
            <th>Days</th>
            <th>Status</th>
            <th>Outcome</th>
            <th style={{ width: 40 }} />
          </tr>
        </thead>
        <tbody>
          {filings.map((f) => {
            const days = daysUntil(f.statutory_deadline);
            return (
              <tr key={f.id}>
                <td>
                  <strong style={{ color: "var(--accent)" }}>
                    {f.target_ticker || "—"}
                  </strong>
                </td>
                <td>{f.jurisdiction}</td>
                <td className="text-muted">{f.authority}</td>
                <td>
                  {f.phase ? <StatusBadge status={f.phase} /> : "—"}
                </td>
                <td>{formatDate(f.statutory_deadline)}</td>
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
                      {days}d
                    </span>
                  )}
                </td>
                <td>
                  <StatusBadge status={f.status} />
                </td>
                <td>{humanize(f.outcome)}</td>
                <td>
                  <button
                    className="btn-icon"
                    onClick={() => onDelete(f.id)}
                    title="Delete"
                  >
                    ✕
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ── Filing form ───────────────────────────────────────────────── */

interface FilingFormProps {
  deals: Deal[];
  onSubmit: (data: RegulatoryFilingCreate) => Promise<void>;
  onClose: () => void;
}

export function FilingForm({ deals, onSubmit, onClose }: FilingFormProps) {
  const [dealId, setDealId] = useState<number | "">(deals[0]?.id ?? "");
  const [jurisdiction, setJurisdiction] = useState("");
  const [authority, setAuthority] = useState("");
  const [phase, setPhase] = useState("phase_1");
  const [status, setStatus] = useState("pre_filing");
  const [filingDate, setFilingDate] = useState("");
  const [deadline, setDeadline] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit() {
    if (!dealId || !jurisdiction.trim() || !authority.trim()) return;
    setSaving(true);
    await onSubmit({
      deal_id: Number(dealId),
      jurisdiction,
      authority,
      phase: phase || null,
      status,
      filing_date: filingDate || null,
      statutory_deadline: deadline || null,
      notes: notes || null,
    });
    setSaving(false);
  }

  return (
    <Modal
      title="Add Regulatory Filing"
      onClose={onClose}
      actions={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            onClick={handleSubmit}
            disabled={saving}
          >
            {saving ? "Saving…" : "Add"}
          </button>
        </>
      }
    >
      <div className="form-group" style={{ marginBottom: 12 }}>
        <label className="form-label">Deal *</label>
        <select
          className="form-select"
          value={dealId}
          onChange={(e) => setDealId(Number(e.target.value))}
        >
          <option value="">Select deal…</option>
          {deals.map((d) => (
            <option key={d.id} value={d.id}>
              {d.target_ticker || d.target_company}
            </option>
          ))}
        </select>
      </div>
      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group">
          <label className="form-label">Jurisdiction *</label>
          <input
            className="form-input"
            value={jurisdiction}
            onChange={(e) => setJurisdiction(e.target.value)}
            placeholder="United States"
          />
        </div>
        <div className="form-group">
          <label className="form-label">Authority *</label>
          <select
            className="form-select"
            value={authority}
            onChange={(e) => setAuthority(e.target.value)}
          >
            <option value="">Select…</option>
            <option value="DOJ">DOJ</option>
            <option value="FTC">FTC</option>
            <option value="EC">EC</option>
            <option value="CMA">CMA</option>
            <option value="ACCC">ACCC</option>
            <option value="JFTC">JFTC</option>
            <option value="SAMR">SAMR</option>
            <option value="Other">Other</option>
          </select>
        </div>
      </div>
      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group">
          <label className="form-label">Phase</label>
          <select
            className="form-select"
            value={phase}
            onChange={(e) => setPhase(e.target.value)}
          >
            <option value="phase_1">Phase 1</option>
            <option value="phase_2">Phase 2</option>
            <option value="cleared">Cleared</option>
          </select>
        </div>
        <div className="form-group">
          <label className="form-label">Status</label>
          <select
            className="form-select"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="pre_filing">Pre-Filing</option>
            <option value="pending">Pending</option>
            <option value="active">Active</option>
            <option value="closed">Closed</option>
          </select>
        </div>
      </div>
      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group">
          <label className="form-label">Filing Date</label>
          <input
            className="form-input"
            type="date"
            value={filingDate}
            onChange={(e) => setFilingDate(e.target.value)}
          />
        </div>
        <div className="form-group">
          <label className="form-label">Statutory Deadline</label>
          <input
            className="form-input"
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
          />
        </div>
      </div>
      <div className="form-group">
        <label className="form-label">Notes</label>
        <textarea
          className="form-textarea"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>
    </Modal>
  );
}
