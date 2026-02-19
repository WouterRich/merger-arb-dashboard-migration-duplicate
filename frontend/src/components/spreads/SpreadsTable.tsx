import type { SpreadRow, SpreadsTotals } from "../../types";
import {
  formatNumber,
  formatPct,
  formatInt,
  spreadColor,
} from "../../utils/format";

interface SpreadsTableProps {
  spreads: SpreadRow[];
  totals: SpreadsTotals;
  onQuickEdit: (dealId: number, field: string, value: string | null) => void;
}

export default function SpreadsTable({
  spreads,
  totals,
  onQuickEdit: _onQuickEdit,
}: SpreadsTableProps) {
  if (spreads.length === 0) {
    return (
      <div className="empty-state">
        <p>No spread terms configured. Add terms to active deals first.</p>
      </div>
    );
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Ticker</th>
            <th>Type</th>
            <th className="num">Target Px</th>
            <th className="num">Acq Px</th>
            <th className="num">Deal Val</th>
            <th className="num">Gross</th>
            <th className="num">Gross %</th>
            <th className="num">Net</th>
            <th className="num">Net %</th>
            <th className="num">Ann Net</th>
            <th className="num">Days</th>
            <th className="num">Down %</th>
            <th className="num">Prob %</th>
            <th className="num">Scale</th>
            <th className="num">Shares</th>
            <th className="num">Gain €</th>
          </tr>
        </thead>
        <tbody>
          {spreads.map((row) => (
            <tr key={row.deal_id}>
              <td>
                <strong style={{ color: "var(--accent)" }}>
                  {row.target_ticker || "—"}
                </strong>
              </td>
              <td className="text-muted">{row.deal_type}</td>
              <td className="num">
                <span className={row.using_override_target ? "override" : ""}>
                  {formatNumber(row.target_px, 2)}
                </span>
              </td>
              <td className="num">
                <span className={row.using_override_acquirer ? "override" : ""}>
                  {formatNumber(row.acquirer_px, 2)}
                </span>
              </td>
              <td className="num">{formatNumber(row.deal_value, 2)}</td>
              <td className="num" style={{ color: spreadColor(row.gross_spread) }}>
                {formatNumber(row.gross_spread, 4)}
              </td>
              <td className="num" style={{ color: spreadColor(row.gross_pct) }}>
                {formatPct(row.gross_pct)}
              </td>
              <td className="num" style={{ color: spreadColor(row.net_spread) }}>
                {formatNumber(row.net_spread, 4)}
              </td>
              <td className="num" style={{ color: spreadColor(row.net_pct) }}>
                {formatPct(row.net_pct)}
              </td>
              <td
                className="num"
                style={{
                  color: spreadColor(row.ann_net),
                  fontWeight: 600,
                }}
              >
                {formatPct(row.ann_net)}
              </td>
              <td className="num">{row.days ?? "—"}</td>
              <td
                className="num"
                style={{ color: row.down_pct != null ? "var(--red)" : undefined }}
              >
                {formatPct(row.down_pct)}
              </td>
              <td className="num">
                {row.impl_prob != null ? `${row.impl_prob.toFixed(1)}%` : "—"}
              </td>
              <td className="num">{row.scaling}%</td>
              <td className="num">{formatInt(row.scaled_shares)}</td>
              <td
                className="num"
                style={{ color: spreadColor(row.gain_eur), fontWeight: 600 }}
              >
                {formatNumber(row.gain_eur, 0)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr
            style={{
              fontWeight: 700,
              borderTop: "2px solid var(--border)",
            }}
          >
            <td colSpan={10} style={{ textAlign: "right", paddingRight: 10 }}>
              Portfolio ({totals.count} deals)
              {totals.avg_ann_net != null && (
                <span className="text-muted" style={{ marginLeft: 12 }}>
                  Avg Ann Net: {formatPct(totals.avg_ann_net)}
                </span>
              )}
            </td>
            <td colSpan={4} />
            <td className="num">{formatInt(totals.risk_eur)} risk</td>
            <td
              className="num"
              style={{ color: spreadColor(totals.gain_eur) }}
            >
              {formatNumber(totals.gain_eur, 0)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
