import { useCallback, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useApi } from "../hooks/useApi";
import { getDeal, updateDeal, deleteDeal } from "../api/deals";
import {
  listResearchItems,
  createResearchItem,
  deleteResearchItem,
} from "../api/research";
import {
  listCalendarEvents,
  createCalendarEvent,
  deleteCalendarEvent,
} from "../api/calendar";
import {
  listRegulatoryFilings,
  createRegulatoryFiling,
  deleteRegulatoryFiling,
} from "../api/regulatory";
import DealForm from "../components/deals/DealForm";
import { ResearchList, ResearchForm } from "../components/research/ResearchList";
import { CalendarView, EventForm } from "../components/calendar/CalendarView";
import {
  RegulatoryTable,
  FilingForm,
} from "../components/regulatory/RegulatoryTable";
import {
  ConfirmDialog,
  ErrorAlert,
  LoadingSpinner,
  StatusBadge,
} from "../components/common";
import { formatDate, formatNumber, humanize } from "../utils/format";
import type {
  CalendarEventCreate,
  Deal,
  DealCreate,
  RegulatoryFilingCreate,
  ResearchItemCreate,
} from "../types";

type Tab = "overview" | "research" | "calendar" | "regulatory";

export default function DealDetailPage() {
  const { dealId } = useParams<{ dealId: string }>();
  const navigate = useNavigate();
  const id = Number(dealId);

  const [tab, setTab] = useState<Tab>("overview");
  const [showEdit, setShowEdit] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [showResearchForm, setShowResearchForm] = useState(false);
  const [showEventForm, setShowEventForm] = useState(false);
  const [showFilingForm, setShowFilingForm] = useState(false);

  const dealFetcher = useCallback(() => getDeal(id), [id]);
  const researchFetcher = useCallback(() => listResearchItems(id), [id]);
  const calendarFetcher = useCallback(
    () => listCalendarEvents({ deal_id: id }),
    [id],
  );
  const regulatoryFetcher = useCallback(
    () => listRegulatoryFilings({ deal_id: id }),
    [id],
  );

  const {
    data: deal,
    loading,
    error,
    refetch: refetchDeal,
  } = useApi<Deal>(dealFetcher, [id]);
  const { data: research, refetch: refetchResearch } = useApi(
    researchFetcher,
    [id],
  );
  const { data: calendar, refetch: refetchCalendar } = useApi(
    calendarFetcher,
    [id],
  );
  const { data: regulatory, refetch: refetchRegulatory } = useApi(
    regulatoryFetcher,
    [id],
  );

  async function handleUpdate(payload: DealCreate) {
    await updateDeal(id, payload);
    setShowEdit(false);
    refetchDeal();
  }

  async function handleDelete() {
    await deleteDeal(id);
    navigate("/");
  }

  async function handleAddResearch(data: ResearchItemCreate) {
    await createResearchItem(id, data);
    setShowResearchForm(false);
    refetchResearch();
  }

  async function handleDeleteResearch(itemId: number) {
    await deleteResearchItem(itemId);
    refetchResearch();
  }

  async function handleAddEvent(data: CalendarEventCreate) {
    await createCalendarEvent(data);
    setShowEventForm(false);
    refetchCalendar();
  }

  async function handleDeleteEvent(eventId: number) {
    await deleteCalendarEvent(eventId);
    refetchCalendar();
  }

  async function handleAddFiling(data: RegulatoryFilingCreate) {
    await createRegulatoryFiling(data);
    setShowFilingForm(false);
    refetchRegulatory();
  }

  async function handleDeleteFiling(filingId: number) {
    await deleteRegulatoryFiling(filingId);
    refetchRegulatory();
  }

  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorAlert message={error} />;
  if (!deal) return <ErrorAlert message="Deal not found" />;

  return (
    <div>
      {/* Header */}
      <div className="page-header">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button className="btn-icon" onClick={() => navigate("/")}>
            ←
          </button>
          <div>
            <h1 className="page-title">
              {deal.target_ticker && (
                <span style={{ color: "var(--accent)", marginRight: 8 }}>
                  {deal.target_ticker}
                </span>
              )}
              {deal.target_company}
            </h1>
            <div
              className="text-muted"
              style={{ fontSize: "0.82rem", marginTop: 2 }}
            >
              {deal.acquirer_company && `← ${deal.acquirer_company}`}
              {deal.acquirer_ticker && ` (${deal.acquirer_ticker})`}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn" onClick={() => setShowEdit(true)}>
            Edit
          </button>
          <button className="btn btn-danger" onClick={() => setShowDelete(true)}>
            Delete
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(160px, 1fr))",
          gap: 12,
          marginBottom: 20,
        }}
      >
        <SummaryCard label="Status" value={<StatusBadge status={deal.status} />} />
        <SummaryCard label="Type" value={humanize(deal.deal_type)} />
        <SummaryCard
          label="Deal Price"
          value={`${formatNumber(deal.deal_price, 2)} ${deal.deal_currency}`}
        />
        <SummaryCard label="Region" value={deal.region} />
        <SummaryCard label="Announced" value={formatDate(deal.announcement_date)} />
        <SummaryCard
          label="Expected Close"
          value={formatDate(deal.expected_close_date)}
        />
        <SummaryCard
          label="Break"
          value={formatNumber(deal.spread_on_break, 2)}
        />
        <SummaryCard label="CVR" value={deal.cvr} />
      </div>

      {/* Tabs */}
      <div className="tabs">
        {(["overview", "research", "calendar", "regulatory"] as Tab[]).map(
          (t) => (
            <button
              key={t}
              className={`tab ${tab === t ? "active" : ""}`}
              onClick={() => setTab(t)}
            >
              {t === "overview"
                ? "Overview"
                : t === "research"
                  ? `Research (${research?.length ?? 0})`
                  : t === "calendar"
                    ? `Calendar (${calendar?.length ?? 0})`
                    : `Regulatory (${regulatory?.length ?? 0})`}
            </button>
          ),
        )}
      </div>

      {/* Tab content */}
      <div className="card">
        {tab === "overview" && (
          <div>
            {deal.investment_thesis && (
              <div style={{ marginBottom: 16 }}>
                <h3
                  style={{
                    fontSize: "0.78rem",
                    textTransform: "uppercase",
                    color: "var(--text-muted)",
                    marginBottom: 6,
                    letterSpacing: "0.04em",
                  }}
                >
                  Investment Thesis
                </h3>
                <p style={{ color: "var(--text-secondary)", whiteSpace: "pre-wrap" }}>
                  {deal.investment_thesis}
                </p>
              </div>
            )}
            {deal.notes && (
              <div>
                <h3
                  style={{
                    fontSize: "0.78rem",
                    textTransform: "uppercase",
                    color: "var(--text-muted)",
                    marginBottom: 6,
                    letterSpacing: "0.04em",
                  }}
                >
                  Notes
                </h3>
                <p style={{ color: "var(--text-secondary)", whiteSpace: "pre-wrap" }}>
                  {deal.notes}
                </p>
              </div>
            )}
            {!deal.investment_thesis && !deal.notes && (
              <div className="text-muted" style={{ textAlign: "center", padding: 20 }}>
                No investment thesis or notes yet. Click Edit to add.
              </div>
            )}
          </div>
        )}

        {tab === "research" && (
          <div>
            <div className="flex-between" style={{ marginBottom: 12 }}>
              <span className="text-muted" style={{ fontSize: "0.82rem" }}>
                {research?.length ?? 0} items
              </span>
              <button
                className="btn btn-sm"
                onClick={() => setShowResearchForm(true)}
              >
                + Add
              </button>
            </div>
            <ResearchList
              items={research ?? []}
              onDelete={handleDeleteResearch}
              onAdd={() => setShowResearchForm(true)}
            />
          </div>
        )}

        {tab === "calendar" && (
          <div>
            <div className="flex-between" style={{ marginBottom: 12 }}>
              <span className="text-muted" style={{ fontSize: "0.82rem" }}>
                {calendar?.length ?? 0} events
              </span>
              <button
                className="btn btn-sm"
                onClick={() => setShowEventForm(true)}
              >
                + Add
              </button>
            </div>
            <CalendarView
              events={calendar ?? []}
              onDelete={handleDeleteEvent}
              onAdd={() => setShowEventForm(true)}
            />
          </div>
        )}

        {tab === "regulatory" && (
          <div>
            <div className="flex-between" style={{ marginBottom: 12 }}>
              <span className="text-muted" style={{ fontSize: "0.82rem" }}>
                {regulatory?.length ?? 0} filings
              </span>
              <button
                className="btn btn-sm"
                onClick={() => setShowFilingForm(true)}
              >
                + Add
              </button>
            </div>
            <RegulatoryTable
              filings={regulatory ?? []}
              onDelete={handleDeleteFiling}
              onAdd={() => setShowFilingForm(true)}
            />
          </div>
        )}
      </div>

      {/* Modals */}
      {showEdit && (
        <DealForm
          deal={deal}
          onSubmit={handleUpdate}
          onClose={() => setShowEdit(false)}
        />
      )}
      {showDelete && (
        <ConfirmDialog
          title="Delete Deal"
          message={`Delete "${deal.target_company}" and all related data? This cannot be undone.`}
          onConfirm={handleDelete}
          onCancel={() => setShowDelete(false)}
        />
      )}
      {showResearchForm && (
        <ResearchForm
          onSubmit={handleAddResearch}
          onClose={() => setShowResearchForm(false)}
        />
      )}
      {showEventForm && deal && (
        <EventForm
          deals={[deal]}
          onSubmit={handleAddEvent}
          onClose={() => setShowEventForm(false)}
        />
      )}
      {showFilingForm && deal && (
        <FilingForm
          deals={[deal]}
          onSubmit={handleAddFiling}
          onClose={() => setShowFilingForm(false)}
        />
      )}
    </div>
  );
}

/* ── Helper component ──────────────────────────────────────────── */

function SummaryCard({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div
      style={{
        background: "var(--bg-tertiary)",
        border: "1px solid var(--border-subtle)",
        borderRadius: "var(--radius-md)",
        padding: "10px 14px",
      }}
    >
      <div
        style={{
          fontSize: "0.68rem",
          textTransform: "uppercase",
          letterSpacing: "0.05em",
          color: "var(--text-muted)",
          marginBottom: 4,
        }}
      >
        {label}
      </div>
      <div style={{ fontSize: "0.9rem", fontWeight: 600 }}>{value}</div>
    </div>
  );
}
