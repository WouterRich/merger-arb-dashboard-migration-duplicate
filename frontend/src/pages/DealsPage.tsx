import { useCallback, useEffect, useMemo, useState } from "react";
import { useApi } from "../hooks/useApi";
import {
  listDeals,
  createDeal,
  updateDeal,
  deleteDeal,
} from "../api/deals";
import { listRegulatoryFilings } from "../api/regulatory";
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
  const [showForm, setShowForm] = useState(false);
  const [editDeal, setEditDeal] = useState<Deal | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  /* Research counts per deal — fetched in parallel */
  const [researchCounts, setResearchCounts] = useState<Map<number, number>>(
    new Map(),
  );

  /* Fetch ALL deals — filtering is done client-side in DealTable */
  const { data, loading, error, refetch } = useApi<DealListResponse>(
    () => listDeals(),
    [],
  );

  /* Regulatory authorities — pending filings grouped by deal_id */
  const regFetcher = useCallback(() => listRegulatoryFilings(), []);
  const { data: allFilings } = useApi<RegulatoryFiling[]>(regFetcher);

  const regulatoryAuthorities = useMemo(() => {
    const map = new Map<number, string[]>();
    if (allFilings) {
      const terminal = new Set(["completed", "approved", "cleared", "approved_with_remedies", "withdrawn", "terminated"]);
      for (const f of allFilings) {
        if (terminal.has(f.status)) continue; // skip completed
        const existing = map.get(f.deal_id) ?? [];
        if (!existing.includes(f.authority)) {
          existing.push(f.authority);
        }
        map.set(f.deal_id, existing);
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
        <button className="btn btn-primary" onClick={() => setShowForm(true)}>
          + New Deal
        </button>
      </div>

      {error && <ErrorAlert message={error} />}
      {loading && !data && <LoadingSpinner />}
      {data && (
        <div className="card">
          <DealTable
            deals={data.items ?? []}
            researchCounts={researchCounts}
            regulatoryAuthorities={regulatoryAuthorities}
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
