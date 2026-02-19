import { useState } from "react";
import type { SpreadTerms, SpreadTermsCreate } from "../../types";
import { Modal } from "../common";

interface SpreadTermsFormProps {
  dealId: number;
  existing?: SpreadTerms | null;
  onSubmit: (data: SpreadTermsCreate) => Promise<void>;
  onClose: () => void;
}

const INITIAL: SpreadTermsCreate = {
  exchange_code: "",
  iso_domicile: "",
  cash_terms: null,
  stock_terms: null,
  acquirer_ticker: "",
  cvr_value: null,
  collar_lower: null,
  collar_lower_ratio: null,
  collar_upper: null,
  collar_upper_ratio: null,
  dividend_target: null,
  div_frequency_target: null,
  next_div_date_target: null,
  dividend_acquirer: null,
  div_frequency_acq: null,
  next_div_date_acq: null,
  borrow_cost_ann: 0,
  scaling: 100,
  price_override_target: null,
  price_override_acquirer: null,
};

export default function SpreadTermsForm({
  existing,
  onSubmit,
  onClose,
}: SpreadTermsFormProps) {
  const [form, setForm] = useState<SpreadTermsCreate>(() =>
    existing
      ? {
          exchange_code: existing.exchange_code ?? "",
          iso_domicile: existing.iso_domicile ?? "",
          cash_terms: existing.cash_terms,
          stock_terms: existing.stock_terms,
          acquirer_ticker: existing.acquirer_ticker ?? "",
          cvr_value: existing.cvr_value,
          collar_lower: existing.collar_lower,
          collar_lower_ratio: existing.collar_lower_ratio,
          collar_upper: existing.collar_upper,
          collar_upper_ratio: existing.collar_upper_ratio,
          dividend_target: existing.dividend_target,
          div_frequency_target: existing.div_frequency_target,
          next_div_date_target: existing.next_div_date_target,
          dividend_acquirer: existing.dividend_acquirer,
          div_frequency_acq: existing.div_frequency_acq,
          next_div_date_acq: existing.next_div_date_acq,
          borrow_cost_ann: existing.borrow_cost_ann,
          scaling: existing.scaling,
          price_override_target: existing.price_override_target,
          price_override_acquirer: existing.price_override_acquirer,
        }
      : INITIAL,
  );
  const [saving, setSaving] = useState(false);

  function set<K extends keyof SpreadTermsCreate>(
    key: K,
    value: SpreadTermsCreate[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function numOrNull(value: string): number | null {
    const n = parseFloat(value);
    return isNaN(n) ? null : n;
  }

  async function handleSubmit() {
    setSaving(true);
    await onSubmit(form);
    setSaving(false);
  }

  return (
    <Modal
      title={existing ? "Edit Spread Terms" : "New Spread Terms"}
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
            {saving ? "Saving…" : "Save"}
          </button>
        </>
      }
    >
      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group">
          <label className="form-label">Exchange Code</label>
          <input
            className="form-input"
            value={form.exchange_code ?? ""}
            onChange={(e) => set("exchange_code", e.target.value)}
            placeholder="US"
          />
        </div>
        <div className="form-group">
          <label className="form-label">ISO Domicile</label>
          <input
            className="form-input"
            value={form.iso_domicile ?? ""}
            onChange={(e) => set("iso_domicile", e.target.value)}
            placeholder="US"
          />
        </div>
        <div className="form-group">
          <label className="form-label">Acquirer Ticker</label>
          <input
            className="form-input"
            value={form.acquirer_ticker ?? ""}
            onChange={(e) => set("acquirer_ticker", e.target.value)}
            placeholder="MSFT UW Equity"
          />
        </div>
      </div>

      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group">
          <label className="form-label">Cash Terms</label>
          <input
            className="form-input"
            type="number"
            step="0.01"
            value={form.cash_terms ?? ""}
            onChange={(e) => set("cash_terms", numOrNull(e.target.value))}
          />
        </div>
        <div className="form-group">
          <label className="form-label">Stock Terms</label>
          <input
            className="form-input"
            type="number"
            step="0.0001"
            value={form.stock_terms ?? ""}
            onChange={(e) => set("stock_terms", numOrNull(e.target.value))}
          />
        </div>
        <div className="form-group">
          <label className="form-label">CVR Value</label>
          <input
            className="form-input"
            type="number"
            step="0.01"
            value={form.cvr_value ?? ""}
            onChange={(e) => set("cvr_value", numOrNull(e.target.value))}
          />
        </div>
      </div>

      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group">
          <label className="form-label">Borrow Cost (% ann)</label>
          <input
            className="form-input"
            type="number"
            step="0.01"
            value={form.borrow_cost_ann ?? 0}
            onChange={(e) =>
              set("borrow_cost_ann", parseFloat(e.target.value) || 0)
            }
          />
        </div>
        <div className="form-group">
          <label className="form-label">Scaling %</label>
          <input
            className="form-input"
            type="number"
            step="1"
            value={form.scaling ?? 100}
            onChange={(e) =>
              set("scaling", parseFloat(e.target.value) || 100)
            }
          />
        </div>
      </div>

      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group">
          <label className="form-label">Target Dividend (ann)</label>
          <input
            className="form-input"
            type="number"
            step="0.01"
            value={form.dividend_target ?? ""}
            onChange={(e) => set("dividend_target", numOrNull(e.target.value))}
          />
        </div>
        <div className="form-group">
          <label className="form-label">Target Div Freq</label>
          <input
            className="form-input"
            type="number"
            step="1"
            value={form.div_frequency_target ?? ""}
            onChange={(e) =>
              set(
                "div_frequency_target",
                e.target.value ? parseInt(e.target.value) : null,
              )
            }
            placeholder="4"
          />
        </div>
        <div className="form-group">
          <label className="form-label">Next Div Date (target)</label>
          <input
            className="form-input"
            type="date"
            value={form.next_div_date_target ?? ""}
            onChange={(e) =>
              set("next_div_date_target", e.target.value || null)
            }
          />
        </div>
      </div>

      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group">
          <label className="form-label">Acq Dividend (ann)</label>
          <input
            className="form-input"
            type="number"
            step="0.01"
            value={form.dividend_acquirer ?? ""}
            onChange={(e) =>
              set("dividend_acquirer", numOrNull(e.target.value))
            }
          />
        </div>
        <div className="form-group">
          <label className="form-label">Acq Div Freq</label>
          <input
            className="form-input"
            type="number"
            step="1"
            value={form.div_frequency_acq ?? ""}
            onChange={(e) =>
              set(
                "div_frequency_acq",
                e.target.value ? parseInt(e.target.value) : null,
              )
            }
            placeholder="4"
          />
        </div>
        <div className="form-group">
          <label className="form-label">Next Div Date (acq)</label>
          <input
            className="form-input"
            type="date"
            value={form.next_div_date_acq ?? ""}
            onChange={(e) =>
              set("next_div_date_acq", e.target.value || null)
            }
          />
        </div>
      </div>

      <div className="form-row">
        <div className="form-group">
          <label className="form-label">Price Override Target</label>
          <input
            className="form-input"
            type="number"
            step="0.01"
            value={form.price_override_target ?? ""}
            onChange={(e) =>
              set("price_override_target", numOrNull(e.target.value))
            }
            placeholder="Leave blank for market"
          />
        </div>
        <div className="form-group">
          <label className="form-label">Price Override Acquirer</label>
          <input
            className="form-input"
            type="number"
            step="0.01"
            value={form.price_override_acquirer ?? ""}
            onChange={(e) =>
              set("price_override_acquirer", numOrNull(e.target.value))
            }
            placeholder="Leave blank for market"
          />
        </div>
      </div>
    </Modal>
  );
}
