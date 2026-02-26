import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useApi } from "../hooks/useApi";
import { getDeal, updateDeal, deleteDeal } from "../api/deals";
import {
  getAnalysis,
  saveAnalysis,
  uploadAnalysisFile,
  analysisFileUrl,
  exportDeal,
  getPrompt,
} from "../api/analysis";
import {
  listResearchItems,
  createResearchItem,
  deleteResearchItem,
  updateResearchItem,
  fetchSecFilings,
  getTypeCounts,
  uploadResearchFile,
} from "../api/research";
import {
  listCalendarEvents,
  createCalendarEvent,
  deleteCalendarEvent,
} from "../api/calendar";
import {
  listRegulatoryFilings,
  createRegulatoryFiling,
  updateRegulatoryFiling,
  deleteRegulatoryFiling,
  listJurisdictions,
} from "../api/regulatory";
import DealForm from "../components/deals/DealForm";
import {
  ResearchList,
  ResearchForm,
} from "../components/research/ResearchList";
import { CalendarView, EventForm } from "../components/calendar/CalendarView";
import {
  RegulatoryTable,
  FilingForm,
} from "../components/regulatory/RegulatoryTable";
import { RegulatoryGantt } from "../components/regulatory/RegulatoryGantt";
import {
  ConfirmDialog,
  ErrorAlert,
  LoadingSpinner,
  StatusBadge,
} from "../components/common";
import { formatDate, formatNumber, humanize } from "../utils/format";
import type {
  CalendarEventCreate,
  CustomPrompt,
  Deal,
  DealAnalysis,
  DealCreate,
  JurisdictionPreset,
  RegulatoryFiling,
  RegulatoryFilingCreate,
  RegulatoryFilingUpdate,
  ResearchItemCreate,
  ResearchItemUpdate,
  SECFetchResponse,
} from "../types";

type Tab = "analysis" | "research" | "calendar" | "regulatory";

export default function DealDetailPage() {
  const { dealId } = useParams<{ dealId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const id = Number(dealId);

  // Read initial tab from navigation state (e.g. from DealTable buttons)
  const navState = location.state as { tab?: string } | null;
  const initialTab: Tab =
    navState?.tab === "research"
      ? "research"
      : navState?.tab === "calendar"
        ? "calendar"
        : navState?.tab === "regulatory"
          ? "regulatory"
          : "analysis";

  const [tab, setTab] = useState<Tab>(initialTab);
  const [showEdit, setShowEdit] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [showResearchForm, setShowResearchForm] = useState(false);
  const [showEventForm, setShowEventForm] = useState(false);
  const [showFilingForm, setShowFilingForm] = useState(false);
  const [editFiling, setEditFiling] = useState<RegulatoryFiling | null>(null);
  const [secFetchLoading, setSecFetchLoading] = useState(false);
  const [secFetchResult, setSecFetchResult] = useState<SECFetchResponse | null>(
    null,
  );
  const [typeCounts, setTypeCounts] = useState<Record<string, number>>({});
  const [uploadLoading, setUploadLoading] = useState(false);

  // Analysis state
  const [analysis, setAnalysis] = useState<DealAnalysis | null>(null);
  const [notes, setNotes] = useState("");
  const [notesSaving, setNotesSaving] = useState(false);
  const [notesSaved, setNotesSaved] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dealPrompt, setDealPrompt] = useState<CustomPrompt | null>(null);
  const [promptExpanded, setPromptExpanded] = useState(false);

  function dealPromptKey(region: string): string {
    if (region === "NA") return "deal_analysis";
    if (region === "EU") return "deal_analysis_eu";
    if (region === "UK") return "deal_analysis_uk";
    return "deal_analysis_intl";
  }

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
  const presetsFetcher = useCallback(() => listJurisdictions(), []);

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
  const { data: presets } = useApi<JurisdictionPreset[]>(presetsFetcher);

  // Fetch analysis on mount
  useEffect(() => {
    getAnalysis(id).then((a) => {
      setAnalysis(a);
      setNotes(a?.analysis_text ?? "");
    });
  }, [id]);

  // Fetch deal-specific AI prompt when region is known
  useEffect(() => {
    if (!deal) return;
    getPrompt(dealPromptKey(deal.region ?? ""))
      .then(setDealPrompt)
      .catch(() => setDealPrompt(null));
  }, [deal?.id, deal?.region]);

  /* ── Handlers ── */

  async function handleUpdate(payload: DealCreate) {
    await updateDeal(id, payload);
    setShowEdit(false);
    refetchDeal();
  }

  async function handleDelete() {
    await deleteDeal(id);
    navigate("/deals");
  }

  async function handleAddResearch(data: ResearchItemCreate) {
    await createResearchItem(id, data);
    setShowResearchForm(false);
    refetchResearch();
  }

  async function handleDeleteResearch(itemId: number) {
    await deleteResearchItem(itemId);
    refetchResearch();
    refreshTypeCounts();
  }

  async function handleEditResearch(itemId: number, data: ResearchItemUpdate) {
    await updateResearchItem(itemId, data);
    refetchResearch();
    refreshTypeCounts();
  }

  async function handleUploadResearchFile(file: File) {
    setUploadLoading(true);
    try {
      await uploadResearchFile(id, file);
      refetchResearch();
      refreshTypeCounts();
    } catch (err) {
      console.error("File upload failed:", err);
    }
    setUploadLoading(false);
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
    refetchCalendar();
  }

  async function handleUpdateFiling(filingId: number, data: RegulatoryFilingUpdate) {
    await updateRegulatoryFiling(filingId, data);
    setEditFiling(null);
    refetchRegulatory();
    refetchCalendar();
  }

  async function handleDeleteFiling(filingId: number) {
    await deleteRegulatoryFiling(filingId);
    refetchRegulatory();
    refetchCalendar();
  }

  async function handleFetchSec() {
    setSecFetchLoading(true);
    setSecFetchResult(null);
    try {
      const result = await fetchSecFilings(id);
      setSecFetchResult(result);
      refetchResearch();
      refreshTypeCounts();
      refetchDeal();
    } catch {
      setSecFetchResult({
        fetched: 0,
        skipped: 0,
        errors: ["SEC fetch failed. Check backend logs for details."],
        target_result: null,
        acquirer_result: null,
      });
    }
    setSecFetchLoading(false);
  }

  async function refreshTypeCounts() {
    try {
      const counts = await getTypeCounts(id);
      setTypeCounts(counts);
    } catch {
      /* non-critical */
    }
  }

  function handleTabChange(t: Tab) {
    setTab(t);
    if (t === "research") refreshTypeCounts();
  }

  /* ── Analysis handlers ── */

  async function handleSaveNotes() {
    setNotesSaving(true);
    setNotesSaved(false);
    await saveAnalysis(id, notes, analysis?.analysis_file_path);
    const updated = await getAnalysis(id);
    setAnalysis(updated);
    setNotesSaving(false);
    setNotesSaved(true);
    setTimeout(() => setNotesSaved(false), 2000);
  }

  async function handleUploadFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const updated = await uploadAnalysisFile(id, file);
    setAnalysis(updated);
    setNotes(updated.analysis_text ?? notes);
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorAlert message={error} />;
  if (!deal) return <ErrorAlert message="Deal not found" />;

  return (
    <div>
      {/* Header */}
      <div className="page-header">
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <button className="btn-icon" onClick={() => navigate("/deals")}>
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
          <button
            className="btn"
            onClick={() => exportDeal(id)}
            title="Export deal + research as AI-ready ZIP"
          >
            Export
          </button>
          <button className="btn" onClick={() => setShowEdit(true)}>
            Edit
          </button>
          <button
            className="btn btn-danger"
            onClick={() => setShowDelete(true)}
          >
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
        <SummaryCard
          label="Status"
          value={<StatusBadge status={deal.status} />}
        />
        <SummaryCard label="Type" value={humanize(deal.deal_type)} />
        <SummaryCard
          label="Deal Price"
          value={`${formatNumber(deal.deal_price, 2)} ${deal.deal_currency}`}
        />
        <SummaryCard label="Region" value={deal.region} />
        <SummaryCard
          label="Announced"
          value={formatDate(deal.announcement_date)}
        />
        <SummaryCard
          label="Expected Close"
          value={formatDate(deal.expected_close_date)}
        />
        <SummaryCard
          label="Break"
          value={formatNumber(deal.spread_on_break, 2)}
        />
        <SummaryCard label="CVR" value={deal.cvr} />
        {deal.target_cik && (
          <SummaryCard
            label="Target CIK"
            value={
              <span style={{ fontFamily: "var(--font-mono)", fontSize: "0.78rem" }}>
                {deal.target_cik}
              </span>
            }
          />
        )}
        {deal.acquirer_cik && (
          <SummaryCard
            label="Acquirer CIK"
            value={
              <span style={{ fontFamily: "var(--font-mono)", fontSize: "0.78rem" }}>
                {deal.acquirer_cik}
              </span>
            }
          />
        )}
      </div>

      {/* Tabs */}
      <div className="tabs">
        {(["analysis", "research", "calendar", "regulatory"] as Tab[]).map(
          (t) => (
            <button
              key={t}
              className={`tab ${tab === t ? "active" : ""}`}
              onClick={() => handleTabChange(t)}
            >
              {t === "analysis"
                ? "Analysis"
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
        {tab === "analysis" && (
          <div>
            {/* Notes / Investment Thesis */}
            <div style={{ marginBottom: 20 }}>
              <div className="flex-between" style={{ marginBottom: 8 }}>
                <h3 className="section-label">Notes &amp; Analysis</h3>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  {notesSaved && (
                    <span style={{ color: "var(--green)", fontSize: "0.78rem" }}>
                      Saved
                    </span>
                  )}
                  <button
                    className="btn btn-sm btn-primary"
                    onClick={handleSaveNotes}
                    disabled={notesSaving}
                  >
                    {notesSaving ? "Saving…" : "Save Notes"}
                  </button>
                </div>
              </div>
              <textarea
                className="form-textarea"
                rows={6}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add your investment thesis, analysis notes, comments..."
                style={{ width: "100%", fontSize: "0.85rem" }}
              />
            </div>

            {/* AI Prompt Preview */}
            {dealPrompt && (
              <div style={{ marginBottom: 20, border: "1px solid var(--border-subtle)", borderRadius: "var(--radius-md)", padding: "12px 14px", background: "var(--bg-secondary)" }}>
                <div className="flex-between" style={{ marginBottom: promptExpanded ? 10 : 0 }}>
                  <span className="section-label" style={{ margin: 0 }}>
                    AI Prompt — {dealPrompt.prompt_name}
                  </span>
                  <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    <Link to="/settings" style={{ fontSize: "0.75rem", color: "var(--accent)" }}>
                      Edit in Settings
                    </Link>
                    <button
                      className="btn btn-sm"
                      onClick={() => setPromptExpanded((v) => !v)}
                    >
                      {promptExpanded ? "Collapse" : "Preview"}
                    </button>
                  </div>
                </div>
                {promptExpanded && (
                  <pre style={{
                    margin: 0,
                    fontSize: "0.75rem",
                    color: "var(--text-secondary)",
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word",
                    maxHeight: 220,
                    overflowY: "auto",
                    background: "var(--bg-tertiary)",
                    borderRadius: "var(--radius-sm)",
                    padding: "10px 12px",
                    lineHeight: 1.5,
                  }}>
                    {dealPrompt.prompt_text.slice(0, 300)}
                    {dealPrompt.prompt_text.length > 300 && "…"}
                  </pre>
                )}
              </div>
            )}

            {/* PDF upload */}
            <div style={{ marginBottom: 16 }}>
              <div className="flex-between" style={{ marginBottom: 8 }}>
                <h3 className="section-label">Analysis Document</h3>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.doc,.txt,.md"
                    onChange={handleUploadFile}
                    style={{ display: "none" }}
                  />
                  <button
                    className="btn btn-sm"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                  >
                    {uploading ? "Uploading…" : analysis?.analysis_file_path ? "Replace File" : "Upload PDF"}
                  </button>
                  {analysis?.analysis_file_path && (
                    <a
                      href={analysisFileUrl(id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-sm"
                    >
                      Open in New Tab
                    </a>
                  )}
                </div>
              </div>

              {analysis?.analysis_file_path ? (
                <div className="pdf-viewer-wrap">
                  <iframe
                    src={analysisFileUrl(id)}
                    title="Analysis document"
                    className="pdf-viewer"
                  />
                </div>
              ) : (
                <div
                  className="empty-state"
                  style={{ padding: "32px 20px", border: "1px dashed var(--border)", borderRadius: "var(--radius-md)" }}
                >
                  <p>No analysis document uploaded. Click "Upload PDF" to add one.</p>
                </div>
              )}
            </div>

            {/* Legacy: show investment thesis if it exists and notes are empty */}
            {deal.investment_thesis && !notes && (
              <div style={{ marginTop: 16 }}>
                <h3 className="section-label">Investment Thesis (from deal)</h3>
                <p
                  style={{
                    color: "var(--text-secondary)",
                    whiteSpace: "pre-wrap",
                    fontSize: "0.85rem",
                  }}
                >
                  {deal.investment_thesis}
                </p>
              </div>
            )}
          </div>
        )}

        {tab === "research" && (
          <div>
            <div className="flex-between" style={{ marginBottom: 12 }}>
              <span className="text-muted" style={{ fontSize: "0.82rem" }}>
                {research?.length ?? 0} items
                {deal.target_cik && (
                  <span style={{ marginLeft: 8, fontSize: "0.72rem", opacity: 0.7 }}>
                    CIK: {deal.target_cik}
                  </span>
                )}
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
              onEdit={handleEditResearch}
              onAdd={() => setShowResearchForm(true)}
              onFetchSec={handleFetchSec}
              onUploadFile={handleUploadResearchFile}
              fetchLoading={secFetchLoading}
              fetchResult={secFetchResult}
              lastSecFetch={deal.last_sec_fetch}
              hasCik={!!deal.target_cik || !!deal.acquirer_cik}
              typeCounts={typeCounts}
              uploadLoading={uploadLoading}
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
            {regulatory && regulatory.length > 0 && presets && (
              <div style={{ marginBottom: 16 }}>
                <RegulatoryGantt filings={regulatory} presets={presets} />
              </div>
            )}
            <RegulatoryTable
              filings={regulatory ?? []}
              presets={presets ?? []}
              viewMode="table"
              onEdit={(f) => setEditFiling(f)}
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
      {showFilingForm && deal && presets && (
        <FilingForm
          deals={[deal]}
          presets={presets}
          onSubmit={handleAddFiling}
          onClose={() => setShowFilingForm(false)}
        />
      )}
      {editFiling && deal && presets && (
        <FilingForm
          deals={[deal]}
          presets={presets}
          editFiling={editFiling}
          onSubmit={handleAddFiling}
          onUpdate={handleUpdateFiling}
          onClose={() => setEditFiling(null)}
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
