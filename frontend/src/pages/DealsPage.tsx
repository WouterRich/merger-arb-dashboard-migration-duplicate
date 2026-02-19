import { useState } from "react";
import { useApi } from "../hooks/useApi";
import { listDeals, createDeal, deleteDeal } from "../api/deals";
import DealTable from "../components/deals/DealTable";
import DealForm from "../components/deals/DealForm";
import {
  ConfirmDialog,
  ErrorAlert,
  LoadingSpinner,
} from "../components/common";
import type { DealCreate, DealListResponse } from "../types";

export default function DealsPage() {
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [regionFilter, setRegionFilter] = useState<string>("");
  const [showForm, setShowForm] = useState(false);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const { data, loading, error, refetch } = useApi<DealListResponse>(
    () =>
      listDeals({
        status: statusFilter || undefined,
        region: regionFilter || undefined,
      }),
    [statusFilter, regionFilter],
  );

  async function handleCreate(payload: DealCreate) {
    await createDeal(payload);
    setShowForm(false);
    refetch();
  }

  async function handleDelete() {
    if (deleteId == null) return;
    await deleteDeal(deleteId);
    setDeleteId(null);
    refetch();
  }

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Deals</h1>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <select
            className="form-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ width: 130 }}
          >
            <option value="">All Status</option>
            <option value="active">Active</option>
            <option value="closed">Closed</option>
            <option value="terminated">Terminated</option>
            <option value="pending">Pending</option>
          </select>
          <select
            className="form-select"
            value={regionFilter}
            onChange={(e) => setRegionFilter(e.target.value)}
            style={{ width: 110 }}
          >
            <option value="">All Regions</option>
            <option value="NA">NA</option>
            <option value="EU">EU</option>
            <option value="APAC">APAC</option>
          </select>
          <button className="btn btn-primary" onClick={() => setShowForm(true)}>
            + New Deal
          </button>
        </div>
      </div>

      {error && <ErrorAlert message={error} />}
      {loading && <LoadingSpinner />}
      {data && (
        <div className="card">
          <DealTable deals={data.items ?? []} />
          <div
            className="text-muted"
            style={{ marginTop: 10, fontSize: "0.78rem" }}
          >
            {data.total} deal{data.total !== 1 ? "s" : ""}
          </div>
        </div>
      )}

      {showForm && (
        <DealForm onSubmit={handleCreate} onClose={() => setShowForm(false)} />
      )}

      {deleteId != null && (
        <ConfirmDialog
          title="Delete Deal"
          message="This will permanently delete the deal and all related data (research, calendar events, regulatory filings, spread terms, price history). This action cannot be undone."
          onConfirm={handleDelete}
          onCancel={() => setDeleteId(null)}
        />
      )}
    </div>
  );
}
