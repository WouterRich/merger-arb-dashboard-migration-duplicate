import { useCallback, useMemo, useState } from "react";
import { useApi } from "../hooks/useApi";
import {
  listRegulatoryFilings,
  createRegulatoryFiling,
  updateRegulatoryFiling,
  deleteRegulatoryFiling,
  listJurisdictions,
} from "../api/regulatory";
import { listDeals } from "../api/deals";
import {
  RegulatoryTable,
  FilingForm,
} from "../components/regulatory/RegulatoryTable";
import { UpcomingDeadlines } from "../components/regulatory/UpcomingDeadlines";
import { ConfirmDialog, ErrorAlert, LoadingSpinner } from "../components/common";
import type {
  DealListResponse,
  JurisdictionPreset,
  RegulatoryFiling,
  RegulatoryFilingCreate,
  RegulatoryFilingUpdate,
} from "../types";

type ViewMode = "table" | "grouped";

export default function RegulatoryPage() {
  const [showForm, setShowForm] = useState(false);
  const [editFiling, setEditFiling] = useState<RegulatoryFiling | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [filterStatus, setFilterStatus] = useState<string>("pending");
  const [viewMode, setViewMode] = useState<ViewMode>("table");

  const filingsFetcher = useCallback(() => listRegulatoryFilings(), []);
  const dealsFetcher = useCallback(() => listDeals(), []);
  const presetsFetcher = useCallback(() => listJurisdictions(), []);

  const { data: filings, loading, error, refetch } =
    useApi<RegulatoryFiling[]>(filingsFetcher);
  const { data: dealsList } = useApi<DealListResponse>(dealsFetcher);
  const { data: presets } = useApi<JurisdictionPreset[]>(presetsFetcher);

  // Filter filings by status
  const filtered = useMemo(() => {
    if (!filings) return [];
    if (filterStatus === "all") return filings;
    if (filterStatus === "pending") return filings.filter((f) => f.status !== "completed");
    return filings.filter((f) => f.status === filterStatus);
  }, [filings, filterStatus]);

  async function handleCreate(data: RegulatoryFilingCreate) {
    await createRegulatoryFiling(data);
    setShowForm(false);
    refetch();
  }

  async function handleUpdate(filingId: number, data: RegulatoryFilingUpdate) {
    await updateRegulatoryFiling(filingId, data);
    setEditFiling(null);
    refetch();
  }

  async function handleInlineDeadline(filingId: number, deadlineIso: string | null) {
    await updateRegulatoryFiling(filingId, { deadline_override: deadlineIso });
    refetch();
  }

  async function handleDelete() {
    if (!deleteId) return;
    await deleteRegulatoryFiling(deleteId);
    setDeleteId(null);
    refetch();
  }

  const statusCounts = useMemo(() => {
    if (!filings) return { all: 0, pending: 0, completed: 0 };
    return {
      all: filings.length,
      pending: filings.filter((f) => f.status !== "completed").length,
      completed: filings.filter((f) => f.status === "completed").length,
    };
  }, [filings]);

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Regulatory Tracker</h1>
        <button className="btn btn-primary" onClick={() => setShowForm(true)}>
          + New Filing
        </button>
      </div>

      {error && <ErrorAlert message={error} />}
      {loading && <LoadingSpinner />}

      {!loading && filings && (
        <div className="reg-page-layout">
          {/* Left: main table */}
          <div className="reg-page-main">
            {/* Controls bar */}
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
              {/* Status pills */}
              <div className="cal-type-pills">
                {(["pending", "all", "completed"] as const).map((s) => (
                  <button
                    key={s}
                    className={`cal-pill ${filterStatus === s ? "cal-pill--active" : ""}`}
                    onClick={() => setFilterStatus(s)}
                  >
                    {s === "pending" ? "Active" : s === "all" ? "All" : "Completed"}
                    <span style={{ marginLeft: 4, opacity: 0.7 }}>
                      ({statusCounts[s]})
                    </span>
                  </button>
                ))}
              </div>

              {/* Spacer */}
              <div style={{ flex: 1 }} />

              {/* View toggle */}
              <div className="reg-view-toggle">
                <button
                  className={`reg-view-btn ${viewMode === "table" ? "reg-view-btn--active" : ""}`}
                  onClick={() => setViewMode("table")}
                  title="Table view"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="18" height="18" rx="2" />
                    <path d="M3 9h18M3 15h18M9 3v18" />
                  </svg>
                </button>
                <button
                  className={`reg-view-btn ${viewMode === "grouped" ? "reg-view-btn--active" : ""}`}
                  onClick={() => setViewMode("grouped")}
                  title="Deal-by-deal view"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="3" width="7" height="7" rx="1" />
                    <rect x="14" y="3" width="7" height="7" rx="1" />
                    <rect x="3" y="14" width="7" height="7" rx="1" />
                    <rect x="14" y="14" width="7" height="7" rx="1" />
                  </svg>
                </button>
              </div>

              <span className="text-muted" style={{ fontSize: "0.72rem" }}>
                {filtered.length} filing{filtered.length !== 1 ? "s" : ""}
              </span>
            </div>

            <div className="card">
              <RegulatoryTable
                filings={filtered}
                presets={presets ?? []}
                viewMode={viewMode}
                onEdit={(f) => setEditFiling(f)}
                onDelete={(id) => setDeleteId(id)}
                onAdd={() => setShowForm(true)}
                onInlineDeadline={handleInlineDeadline}
              />
            </div>
          </div>

          {/* Right: upcoming deadlines sidebar */}
          <div className="reg-page-sidebar">
            <div className="card" style={{ padding: 16 }}>
              <UpcomingDeadlines filings={filings} presets={presets ?? []} maxItems={14} />
            </div>
          </div>
        </div>
      )}

      {/* Create modal */}
      {showForm && dealsList && presets && (
        <FilingForm
          deals={dealsList.items}
          presets={presets}
          onSubmit={handleCreate}
          onClose={() => setShowForm(false)}
        />
      )}

      {/* Edit modal */}
      {editFiling && dealsList && presets && (
        <FilingForm
          deals={dealsList.items}
          presets={presets}
          editFiling={editFiling}
          onSubmit={handleCreate}
          onUpdate={handleUpdate}
          onClose={() => setEditFiling(null)}
        />
      )}

      {/* Delete confirm */}
      {deleteId && (
        <ConfirmDialog
          title="Delete Filing"
          message="Delete this regulatory filing and its linked calendar events? This cannot be undone."
          onConfirm={handleDelete}
          onCancel={() => setDeleteId(null)}
        />
      )}
    </div>
  );
}
