import { useNavigate } from "react-router-dom";
import type { Deal } from "../../types";
import { StatusBadge } from "../common";
import { formatDate, formatNumber, humanize } from "../../utils/format";

interface DealTableProps {
  deals: Deal[];
}

export default function DealTable({ deals }: DealTableProps) {
  const navigate = useNavigate();

  if (!deals || deals.length === 0) {
    return (
      <div className="empty-state">
        <p>No deals found. Add a deal to get started.</p>
      </div>
    );
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Ticker</th>
            <th>Target</th>
            <th>Acquirer</th>
            <th>Type</th>
            <th className="num">Price</th>
            <th>Status</th>
            <th>Region</th>
            <th>Announce</th>
            <th>Close</th>
          </tr>
        </thead>
        <tbody>
          {deals.map((deal) => (
            <tr
              key={deal.id}
              className="clickable"
              onClick={() => navigate(`/deals/${deal.id}`)}
            >
              <td>
                <strong style={{ color: "var(--accent)" }}>
                  {deal.target_ticker || "—"}
                </strong>
              </td>
              <td>{deal.target_company}</td>
              <td>{deal.acquirer_company || "—"}</td>
              <td>{humanize(deal.deal_type)}</td>
              <td className="num">
                {formatNumber(deal.deal_price, 2)}{" "}
                <span className="text-muted">{deal.deal_currency}</span>
              </td>
              <td>
                <StatusBadge status={deal.status} />
              </td>
              <td>{deal.region}</td>
              <td>{formatDate(deal.announcement_date)}</td>
              <td>{formatDate(deal.expected_close_date)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
