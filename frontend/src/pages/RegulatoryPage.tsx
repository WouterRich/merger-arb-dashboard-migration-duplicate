import { useCallback, useState } from "react";
import { useApi } from "../hooks/useApi";
import {
  listRegulatoryFilings,
  createRegulatoryFiling,
  deleteRegulatoryFiling,
} from "../api/regulatory";
import { listDeals } from "../api/deals";
import {
  RegulatoryTable,
  FilingForm,
} from "../components/regulatory/RegulatoryTable";
import { ErrorAlert, LoadingSpinner } from "../components/common";
import type {
  DealListResponse,
  RegulatoryFiling,
  RegulatoryFilingCreate,
} from "../types";

export default function RegulatoryPage() {
  const [showForm, setShowForm] = useState(false);

  const filingsFetcher = useCallback(() => listRegulatoryFilings(), []);
  const dealsFetcher = useCallback(() => listDeals({ status: "active" }), []);

  const { data: filings, loading, error, refetch } =
    useApi<RegulatoryFiling[]>(filingsFetcher);
  const { data: dealsList } = useApi<DealListResponse>(dealsFetcher);

  async function handleCreate(data: RegulatoryFilingCreate) {
    await createRegulatoryFiling(data);
    setShowForm(false);
    refetch();
  }

  async function handleDelete(filingId: number) {
    await deleteRegulatoryFiling(filingId);
    refetch();
  }

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Regulatory</h1>
        <button className="btn btn-primary" onClick={() => setShowForm(true)}>
          + New Filing
        </button>
      </div>

      {error && <ErrorAlert message={error} />}
      {loading && <LoadingSpinner />}
      {filings && (
        <div className="card">
          <RegulatoryTable
            filings={filings ?? []}
            onDelete={handleDelete}
            onAdd={() => setShowForm(true)}
          />
        </div>
      )}

      {showForm && dealsList && (
        <FilingForm
          deals={dealsList.items}
          onSubmit={handleCreate}
          onClose={() => setShowForm(false)}
        />
      )}
    </div>
  );
}
