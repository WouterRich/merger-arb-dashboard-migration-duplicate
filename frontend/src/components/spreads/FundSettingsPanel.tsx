import { useState } from "react";
import type { FundRate, FundSettings, FundSettingsUpdate } from "../../types";
import { formatNumber } from "../../utils/format";

interface FundSettingsPanelProps {
  settings: FundSettings;
  rates: FundRate[];
  onUpdateSettings: (data: FundSettingsUpdate) => Promise<void>;
  onCreateRate: (data: {
    rate_type: string;
    region_code: string;
    label: string;
    value: number;
  }) => Promise<void>;
  onDeleteRate: (rateId: number) => Promise<void>;
}

export default function FundSettingsPanel({
  settings,
  rates,
  onUpdateSettings,
  onCreateRate,
  onDeleteRate,
}: FundSettingsPanelProps) {
  const [fundSize, setFundSize] = useState(settings.fund_size.toString());
  const [riskPerDeal, setRiskPerDeal] = useState(
    settings.risk_per_deal.toString(),
  );
  const [baseCurrency, setBaseCurrency] = useState(settings.base_currency);
  const [saving, setSaving] = useState(false);

  // New rate form
  const [newType, setNewType] = useState("funding");
  const [newCode, setNewCode] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [newValue, setNewValue] = useState("");

  async function handleSaveSettings() {
    setSaving(true);
    await onUpdateSettings({
      fund_size: parseFloat(fundSize) || 0,
      risk_per_deal: parseFloat(riskPerDeal) || 0,
      base_currency: baseCurrency,
    });
    setSaving(false);
  }

  async function handleAddRate() {
    if (!newCode || !newValue) return;
    await onCreateRate({
      rate_type: newType,
      region_code: newCode,
      label: newLabel,
      value: parseFloat(newValue) || 0,
    });
    setNewCode("");
    setNewLabel("");
    setNewValue("");
  }

  const grouped: Record<string, FundRate[]> = {};
  for (const r of rates) {
    (grouped[r.rate_type] ??= []).push(r);
  }

  return (
    <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
      {/* Fund settings card */}
      <div className="card" style={{ flex: "1 1 280px" }}>
        <div className="card-header">
          <h3 className="card-title">Fund Settings</h3>
        </div>
        <div className="form-group" style={{ marginBottom: 10 }}>
          <label className="form-label">Fund Size</label>
          <input
            className="form-input"
            type="number"
            value={fundSize}
            onChange={(e) => setFundSize(e.target.value)}
          />
        </div>
        <div className="form-group" style={{ marginBottom: 10 }}>
          <label className="form-label">Risk per Deal</label>
          <input
            className="form-input"
            type="number"
            value={riskPerDeal}
            onChange={(e) => setRiskPerDeal(e.target.value)}
          />
        </div>
        <div className="form-group" style={{ marginBottom: 14 }}>
          <label className="form-label">Base Currency</label>
          <select
            className="form-select"
            value={baseCurrency}
            onChange={(e) => setBaseCurrency(e.target.value)}
          >
            <option value="EUR">EUR</option>
            <option value="USD">USD</option>
            <option value="GBP">GBP</option>
          </select>
        </div>
        <button
          className="btn btn-primary"
          onClick={handleSaveSettings}
          disabled={saving}
        >
          {saving ? "Saving…" : "Save Settings"}
        </button>
      </div>

      {/* Fund rates card */}
      <div className="card" style={{ flex: "2 1 400px" }}>
        <div className="card-header">
          <h3 className="card-title">Fund Rates</h3>
        </div>

        {Object.entries(grouped).map(([rateType, items]) => (
          <div key={rateType} style={{ marginBottom: 14 }}>
            <h4
              style={{
                fontSize: "0.78rem",
                textTransform: "uppercase",
                color: "var(--text-muted)",
                marginBottom: 6,
                letterSpacing: "0.04em",
              }}
            >
              {rateType}
            </h4>
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Label</th>
                  <th className="num">Value</th>
                  <th style={{ width: 40 }} />
                </tr>
              </thead>
              <tbody>
                {items.map((rate) => (
                  <tr key={rate.id}>
                    <td>{rate.region_code}</td>
                    <td className="text-muted">{rate.label}</td>
                    <td className="num">{formatNumber(rate.value, 6)}</td>
                    <td>
                      <button
                        className="btn-icon"
                        onClick={() => onDeleteRate(rate.id)}
                        title="Delete rate"
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

        {/* Add rate */}
        <div
          style={{
            marginTop: 14,
            display: "flex",
            gap: 8,
            alignItems: "flex-end",
            flexWrap: "wrap",
          }}
        >
          <div className="form-group" style={{ flex: "0 0 120px" }}>
            <label className="form-label">Type</label>
            <select
              className="form-select"
              value={newType}
              onChange={(e) => setNewType(e.target.value)}
            >
              <option value="funding">Funding</option>
              <option value="withholding_tax">WHT</option>
              <option value="fx">FX</option>
            </select>
          </div>
          <div className="form-group" style={{ flex: "0 0 80px" }}>
            <label className="form-label">Code</label>
            <input
              className="form-input"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              placeholder="USD"
            />
          </div>
          <div className="form-group" style={{ flex: "1 0 120px" }}>
            <label className="form-label">Label</label>
            <input
              className="form-input"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="US Dollar"
            />
          </div>
          <div className="form-group" style={{ flex: "0 0 100px" }}>
            <label className="form-label">Value</label>
            <input
              className="form-input"
              type="number"
              step="0.000001"
              value={newValue}
              onChange={(e) => setNewValue(e.target.value)}
            />
          </div>
          <button className="btn btn-sm" onClick={handleAddRate}>
            Add
          </button>
        </div>
      </div>
    </div>
  );
}
