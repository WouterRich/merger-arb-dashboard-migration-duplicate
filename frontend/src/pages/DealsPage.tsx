import { useCallback, useEffect, useMemo, useState } from "react";
import { useApi } from "../hooks/useApi";
import {
  listDeals,
  createDeal,
  updateDeal,
  deleteDeal,
} from "../api/deals";
import { listRegulatoryFilings } from "../api/regulatory";
import { listCalendarEvents } from "../api/calendar";
import DealTable from "../components/deals/DealTable";
import DealForm from "../components/deals/DealForm";
import {
  ConfirmDialog,
  ErrorAlert,
  LoadingSpinner,
} from "../components/common";
import type {
  Deal,
  DealCreate,
  DealUpdate,
  DealListResponse,
  RegulatoryFiling,
} from "../types";
import api from "../api/client";

/* ── Page ──────────────────────────────────────────────────────── */

export default function DealsPage() {
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [regionFilter, setRegionFilter] = useState<string>("");
  const [showForm, setShowForm] = useState(false);
  const [editDeal, setEditDeal] = useState<Deal | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  /* Research counts per deal — fetched in parallel */
  const [researchCounts, setResearchCounts] = useState<Map<number, number>>(
    new Map(),
  );

  const { data, loading, error, refetch } = useApi<DealListResponse>(
    () =>
      listDeals({
        status: statusFilter || undefined,
        region: regionFilter || undefined,
      }),
    [statusFilter, regionFilter],
  );

  /* Regulatory counts — fetch all filings once, count by deal_id */
  const regFetcher = useCallback(() => listRegulatoryFilings(), []);
  const { data: allFilings } = useApi<RegulatoryFiling[]>(regFetcher);

  const regulatoryCounts = useMemo(() => {
    const map = new Map<number, number>();
    if (allFilings) {
      for (const f of allFilings) {
        map.set(f.deal_id, (map.get(f.deal_id) ?? 0) + 1);
      }
    }
    return map;
  }, [allFilings]);

  /* Fetch research counts for each deal */
  useEffect(() => {
    if (!data?.items?.length) return;
    let cancelled = false;

    async function fetchCounts() {
      const counts = new Map<number, number>();
      await Promise.all(
        data!.items.map(async (deal) => {
          try {
            const { data: items } = await api.get(`/research/${deal.id}`);
            counts.set(deal.id, Array.isArray(items) ? items.length : 0);
          } catch {
            counts.set(deal.id, 0);
          }
        }),
      );
      if (!cancelled) setResearchCounts(counts);
    }

    fetchCounts();
    return () => { cancelled = true; };
  }, [data]);

  /* Handlers */
  async function handleCreate(payload: DealCreate) {
    await createDeal(payload);
    setShowForm(false);
    refetch();
  }

  async function handleUpdate(payload: DealCreate) {
    if (!editDeal) return;
    await updateDeal(editDeal.id, payload);
    setEditDeal(null);
    refetch();
  }

  async function handleInlineUpdate(dealId: number, patch: DealUpdate) {
    await updateDeal(dealId, patch);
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
          <DealTable
            deals={data.items ?? []}
            researchCounts={researchCounts}
            regulatoryCounts={regulatoryCounts}
            onInlineUpdate={handleInlineUpdate}
            onDelete={(id) => setDeleteId(id)}
            onEdit={(deal) => setEditDeal(deal)}
          />
          <div
            className="text-muted"
            style={{ marginTop: 10, fontSize: "0.78rem" }}
          >
            {data.total} deal{data.total !== 1 ? "s" : ""}
            {" · "}
            <span style={{ fontSize: "0.72rem" }}>
              Double-click Exp. Close or Spread/Break to edit inline
            </span>
          </div>
        </div>
      )}

      {showForm && (
        <DealForm onSubmit={handleCreate} onClose={() => setShowForm(false)} />
      )}

      {editDeal && (
        <DealForm
          deal={editDeal}
          onSubmit={handleUpdate}
          onClose={() => setEditDeal(null)}
        />
      )}

      {deleteId != null && (
        <ConfirmDialog
          title="Delete Deal"
          message="This will permanently delete the deal and all related data. This action cannot be undone."
          onConfirm={handleDelete}
          onCancel={() => setDeleteId(null)}
        />
      )}
    </div>
  );
}
