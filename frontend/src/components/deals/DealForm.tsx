import { useState } from "react";
import type { Deal, DealCreate } from "../../types";
import { Modal } from "../common";
import { DateInput, isoToDisplay, displayToIso } from "../common/DateInput";

/* ── Component ─────────────────────────────────────────────────── */

interface DealFormProps {
  deal?: Deal | null;
  onSubmit: (data: DealCreate) => Promise<void>;
  onClose: () => void;
}

const INITIAL: DealCreate = {
  target_ticker: "",
  target_company: "",
  acquirer_ticker: "",
  acquirer_company: "",
  deal_price: null,
  deal_currency: "USD",
  cash_per_share: null,
  exchange_ratio: null,
  deal_type: "cash",
  cvr: "No",
  spread_on_break: null,
  announcement_date: null,
  expected_close_date: null,
  status: "active",
  region: "NA",
  investment_thesis: "",
  notes: "",
};

export default function DealForm({ deal, onSubmit, onClose }: DealFormProps) {
  const [form, setForm] = useState<DealCreate>(() =>
    deal
      ? {
          target_ticker: deal.target_ticker ?? "",
          target_cik: deal.target_cik ?? "",
          target_company: deal.target_company,
          acquirer_ticker: deal.acquirer_ticker ?? "",
          acquirer_cik: deal.acquirer_cik ?? "",
          acquirer_company: deal.acquirer_company ?? "",
          deal_price: deal.deal_price,
          deal_currency: deal.deal_currency,
          cash_per_share: deal.cash_per_share,
          exchange_ratio: deal.exchange_ratio,
          deal_type: deal.deal_type,
          cvr: deal.cvr,
          spread_on_break: deal.spread_on_break,
          announcement_date: deal.announcement_date,
          expected_close_date: deal.expected_close_date,
          status: deal.status,
          region: deal.region,
          investment_thesis: deal.investment_thesis ?? "",
          notes: deal.notes ?? "",
        }
      : INITIAL,
  );
  const [saving, setSaving] = useState(false);

  /* Display values for the two date fields */
  const [annDisplay, setAnnDisplay] = useState(
    isoToDisplay(deal?.announcement_date),
  );
  const [closeDisplay, setCloseDisplay] = useState(
    isoToDisplay(deal?.expected_close_date),
  );
  const [annError, setAnnError] = useState<string | null>(null);
  const [closeError, setCloseError] = useState<string | null>(null);

  function set<K extends keyof DealCreate>(key: K, value: DealCreate[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function numOrNull(value: string): number | null {
    const n = parseFloat(value);
    return isNaN(n) ? null : n;
  }

  async function handleSubmit() {
    if (!form.target_company?.trim()) return;

    // Validate dates
    let valid = true;
    if (annDisplay.trim()) {
      const iso = displayToIso(annDisplay);
      if (!iso) { setAnnError("Use MM/DD/YYYY"); valid = false; }
      else { set("announcement_date", iso); setAnnError(null); }
    } else {
      set("announcement_date", null);
      setAnnError(null);
    }

    if (closeDisplay.trim()) {
      const iso = displayToIso(closeDisplay);
      if (!iso) { setCloseError("Use MM/DD/YYYY"); valid = false; }
      else { set("expected_close_date", iso); setCloseError(null); }
    } else {
      set("expected_close_date", null);
      setCloseError(null);
    }

    if (!valid) return;

    setSaving(true);
    // Build final payload with parsed dates
    const payload = {
      ...form,
      announcement_date: annDisplay.trim() ? displayToIso(annDisplay) : null,
      expected_close_date: closeDisplay.trim() ? displayToIso(closeDisplay) : null,
    };
    await onSubmit(payload);
    setSaving(false);
  }

  return (
    <Modal
      title={deal ? "Edit Deal" : "New Deal"}
      onClose={onClose}
      actions={
        <>
          <button className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={handleSubmit} disabled={saving}>
            {saving ? "Saving…" : deal ? "Update" : "Create"}
          </button>
        </>
      }
    >
      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group">
          <label className="form-label">Target Ticker</label>
          <input className="form-input" value={form.target_ticker ?? ""} onChange={(e) => set("target_ticker", e.target.value)} placeholder="ATVI" />
        </div>
        <div className="form-group">
          <label className="form-label">Target Company *</label>
          <input className="form-input" value={form.target_company ?? ""} onChange={(e) => set("target_company", e.target.value)} placeholder="Activision Blizzard" required />
        </div>
      </div>

      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group">
          <label className="form-label">Acquirer Ticker</label>
          <input className="form-input" value={form.acquirer_ticker ?? ""} onChange={(e) => set("acquirer_ticker", e.target.value)} placeholder="MSFT" />
        </div>
        <div className="form-group">
          <label className="form-label">Acquirer Company</label>
          <input className="form-input" value={form.acquirer_company ?? ""} onChange={(e) => set("acquirer_company", e.target.value)} placeholder="Microsoft" />
        </div>
      </div>

      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group">
          <label className="form-label">Deal Price</label>
          <input className="form-input" type="number" step="0.01" value={form.deal_price ?? ""} onChange={(e) => set("deal_price", numOrNull(e.target.value))} />
        </div>
        <div className="form-group">
          <label className="form-label">Currency</label>
          <select className="form-select" value={form.deal_currency ?? "USD"} onChange={(e) => set("deal_currency", e.target.value)}>
            <option value="USD">USD</option><option value="EUR">EUR</option><option value="GBP">GBP</option><option value="CAD">CAD</option><option value="AUD">AUD</option><option value="SEK">SEK</option><option value="NOK">NOK</option>
          </select>
        </div>
        <div className="form-group">
          <label className="form-label">Deal Type</label>
          <select className="form-select" value={form.deal_type ?? "cash"} onChange={(e) => set("deal_type", e.target.value)}>
            <option value="cash">Cash</option><option value="stock">Stock</option><option value="combo">Combo</option>
          </select>
        </div>
      </div>

      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group">
          <label className="form-label">Cash / Share</label>
          <input className="form-input" type="number" step="0.01" value={form.cash_per_share ?? ""} onChange={(e) => set("cash_per_share", numOrNull(e.target.value))} />
        </div>
        <div className="form-group">
          <label className="form-label">Exchange Ratio</label>
          <input className="form-input" type="number" step="0.0001" value={form.exchange_ratio ?? ""} onChange={(e) => set("exchange_ratio", numOrNull(e.target.value))} />
        </div>
        <div className="form-group">
          <label className="form-label">Break Price</label>
          <input className="form-input" type="number" step="0.01" value={form.spread_on_break ?? ""} onChange={(e) => set("spread_on_break", numOrNull(e.target.value))} />
        </div>
      </div>

      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group">
          <label className="form-label">Announce Date (MM/DD/YYYY)</label>
          <DateInput value={annDisplay} onChange={(v) => { setAnnDisplay(v); setAnnError(null); }} error={annError} />
        </div>
        <div className="form-group">
          <label className="form-label">Expected Close (MM/DD/YYYY)</label>
          <DateInput value={closeDisplay} onChange={(v) => { setCloseDisplay(v); setCloseError(null); }} error={closeError} />
        </div>
      </div>

      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group">
          <label className="form-label">Status</label>
          <select className="form-select" value={form.status ?? "active"} onChange={(e) => set("status", e.target.value)}>
            <option value="active">Active</option><option value="closed">Closed</option><option value="terminated">Terminated</option><option value="pending">Pending</option>
          </select>
        </div>
        <div className="form-group">
          <label className="form-label">Region</label>
          <select className="form-select" value={form.region ?? "NA"} onChange={(e) => set("region", e.target.value)}>
            <option value="NA">NA</option><option value="EU">EU</option><option value="APAC">APAC</option><option value="OTHER">OTHER</option>
          </select>
        </div>
        <div className="form-group">
          <label className="form-label">CVR</label>
          <select className="form-select" value={form.cvr ?? "No"} onChange={(e) => set("cvr", e.target.value)}>
            <option value="No">No</option><option value="Yes">Yes</option>
          </select>
        </div>
      </div>

      <div className="form-group" style={{ marginBottom: 12 }}>
        <label className="form-label">Investment Thesis</label>
        <textarea className="form-textarea" rows={3} value={form.investment_thesis ?? ""} onChange={(e) => set("investment_thesis", e.target.value)} />
      </div>

      <div className="form-group">
        <label className="form-label">Notes</label>
        <textarea className="form-textarea" rows={2} value={form.notes ?? ""} onChange={(e) => set("notes", e.target.value)} />
      </div>
    </Modal>
  );
}
