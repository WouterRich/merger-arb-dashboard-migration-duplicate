import { useRef, useState } from "react";
import type {
  ResearchItem,
  ResearchItemCreate,
  ResearchItemUpdate,
  SECFetchResponse,
} from "../../types";
import { researchFileUrl } from "../../api/research";
import { Modal } from "../common";
import { formatDate } from "../../utils/format";
import { DateInput, displayToIso, isoToDisplay } from "../common/DateInput";

/* ── Filing type badge colors ────────────────────────────────────── */

const FILING_TYPE_COLORS: Record<string, string> = {
  "DEFM14A": "#7c3aed",
  "PREM14A": "#7c3aed",
  "8-K": "#2563eb",
  "8-K/A": "#2563eb",
  "S-4": "#0891b2",
  "S-4/A": "#0891b2",
  "F-4": "#0891b2",
  "SC 13D": "#d97706",
  "SC 14D-9": "#d97706",
  "SC TO-T": "#d97706",
  "425": "#059669",
  "10-K": "#6b7280",
  "10-Q": "#6b7280",
  "EX-2.1": "#dc2626",
  "EX-99.1": "#ea580c",
  "EX-10.1": "#ea580c",
};

function FilingBadge({ type }: { type: string }) {
  const color = FILING_TYPE_COLORS[type] || "#6b7280";
  return (
    <span
      style={{
        display: "inline-block",
        fontSize: "0.68rem",
        fontWeight: 600,
        padding: "1px 6px",
        borderRadius: 3,
        background: color + "20",
        color,
        fontFamily: "var(--font-mono)",
        whiteSpace: "nowrap",
      }}
    >
      {type}
    </span>
  );
}

/* ── Research List ───────────────────────────────────────────────── */

interface ResearchListProps {
  items: ResearchItem[];
  onDelete: (itemId: number) => void;
  onAdd: () => void;
  onFetchSec?: () => void;
  fetchLoading?: boolean;
  fetchResult?: SECFetchResponse | null;
  lastSecFetch?: string | null;
  hasCik?: boolean;
  typeCounts?: Record<string, number>;
  onUploadFile?: (file: File) => void;
  uploadLoading?: boolean;
  onEdit?: (itemId: number, data: ResearchItemUpdate) => void;
}

export function ResearchList({
  items,
  onDelete,
  onAdd,
  onFetchSec,
  fetchLoading,
  fetchResult,
  lastSecFetch,
  hasCik,
  typeCounts,
  onUploadFile,
  uploadLoading,
  onEdit,
}: ResearchListProps) {
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const [editingItem, setEditingItem] = useState<ResearchItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !onUploadFile) return;
    onUploadFile(file);
    e.target.value = "";
  }

  // Client-side filter (type filter + search also done on client for responsiveness)
  const filtered = items.filter((item) => {
    if (typeFilter && item.research_type !== typeFilter) return false;
    if (search) {
      const q = search.toLowerCase();
      if (
        !item.title.toLowerCase().includes(q) &&
        !(item.filing_description || "").toLowerCase().includes(q) &&
        !(item.filing_type || "").toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  // Compute days since last fetch
  let daysSinceFetch: number | null = null;
  if (lastSecFetch) {
    const fetchDate = new Date(lastSecFetch);
    const now = new Date();
    daysSinceFetch = Math.floor(
      (now.getTime() - fetchDate.getTime()) / (1000 * 60 * 60 * 24),
    );
  }

  const allTypes = typeCounts
    ? Object.entries(typeCounts).sort((a, b) => b[1] - a[1])
    : [];

  return (
    <div>
      {/* Upload file input (hidden) */}
      {onUploadFile && (
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.docx,.doc,.txt,.md,.csv,.html,.png,.jpg,.jpeg"
          onChange={handleFileChange}
          style={{ display: "none" }}
        />
      )}

      {/* SEC Fetch panel */}
      {onFetchSec && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "10px 14px",
            background: "var(--bg-tertiary)",
            border: "1px solid var(--border-subtle)",
            borderRadius: "var(--radius-md)",
            marginBottom: 12,
            flexWrap: "wrap",
          }}
        >
          <button
            className="btn btn-primary"
            onClick={onFetchSec}
            disabled={fetchLoading || !hasCik}
            style={{ fontSize: "0.82rem" }}
          >
            {fetchLoading ? "Fetching SEC filings…" : "⟳ Fetch SEC Filings"}
          </button>

          {onUploadFile && (
            <button
              className="btn"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadLoading}
              style={{ fontSize: "0.82rem" }}
            >
              {uploadLoading ? "Uploading…" : "↑ Upload File"}
            </button>
          )}

          {!hasCik && (
            <span className="text-muted" style={{ fontSize: "0.78rem" }}>
              No CIK — add a US Equity ticker to enable SEC fetch
            </span>
          )}

          {daysSinceFetch !== null && (
            <span style={{
              fontSize: "0.78rem",
              color: daysSinceFetch < 3 ? "var(--green)" : daysSinceFetch <= 14 ? "#f59e0b" : "var(--red)",
            }}>
              Last fetch:{" "}
              {daysSinceFetch === 0
                ? "today"
                : daysSinceFetch === 1
                  ? "yesterday"
                  : `${daysSinceFetch} days ago`}
            </span>
          )}

          {/* Fetch result message */}
          {fetchResult && !fetchLoading && (
            <span
              style={{
                fontSize: "0.78rem",
                color: fetchResult.fetched > 0 ? "#059669" : "var(--text-muted)",
              }}
            >
              {fetchResult.fetched > 0
                ? `✓ ${fetchResult.fetched} new filing(s) fetched`
                : "No new filings found"}
              {fetchResult.skipped > 0 && `, ${fetchResult.skipped} already existed`}
            </span>
          )}
        </div>
      )}

      {/* Fetch errors */}
      {fetchResult?.errors && fetchResult.errors.length > 0 && !fetchLoading && (
        <div
          style={{
            padding: "8px 12px",
            background: "#dc262610",
            border: "1px solid #dc262630",
            borderRadius: "var(--radius-md)",
            marginBottom: 12,
            fontSize: "0.78rem",
            color: "#dc2626",
          }}
        >
          {fetchResult.errors.map((err, i) => (
            <div key={i}>{err}</div>
          ))}
        </div>
      )}

      {/* Type filter pills + search */}
      {items.length > 0 && (
        <div
          style={{
            display: "flex",
            gap: 8,
            marginBottom: 12,
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <button
            className={`btn btn-sm ${!typeFilter ? "btn-primary" : ""}`}
            onClick={() => setTypeFilter("")}
            style={{ fontSize: "0.72rem" }}
          >
            All ({items.length})
          </button>
          {allTypes.map(([type, count]) => (
            <button
              key={type}
              className={`btn btn-sm ${typeFilter === type ? "btn-primary" : ""}`}
              onClick={() => setTypeFilter(typeFilter === type ? "" : type)}
              style={{ fontSize: "0.72rem" }}
            >
              {type} ({count})
            </button>
          ))}

          <div style={{ marginLeft: "auto" }}>
            <input
              className="form-input"
              type="text"
              placeholder="Search…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ fontSize: "0.78rem", padding: "4px 8px", width: 180 }}
            />
          </div>
        </div>
      )}

      {/* Empty state */}
      {items.length === 0 && !fetchLoading && (
        <div className="empty-state">
          <p>No research items yet.</p>
          <button
            className="btn btn-primary"
            style={{ marginTop: 12 }}
            onClick={onAdd}
          >
            + Add Item
          </button>
        </div>
      )}

      {/* Edit modal */}
      {editingItem && onEdit && (
        <ResearchEditForm
          item={editingItem}
          onSubmit={async (data) => {
            await onEdit(editingItem.id, data);
            setEditingItem(null);
          }}
          onClose={() => setEditingItem(null)}
        />
      )}

      {/* Table */}
      {filtered.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Title</th>
                <th>Type</th>
                <th>Filing</th>
                <th>Description</th>
                <th>Source</th>
                <th>Date</th>
                <th style={{ width: 50 }}>File</th>
                <th style={{ width: 60 }} />
              </tr>
            </thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id}>
                  <td style={{ maxWidth: 350 }}>
                    {item.url ? (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ wordBreak: "break-word" }}
                      >
                        {item.title}
                      </a>
                    ) : (
                      <span style={{ wordBreak: "break-word" }}>
                        {item.title}
                      </span>
                    )}
                  </td>
                  <td className="text-muted" style={{ fontSize: "0.78rem" }}>
                    {item.research_type}
                  </td>
                  <td>
                    {item.filing_type ? (
                      <FilingBadge type={item.filing_type} />
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td
                    className="text-muted"
                    style={{ fontSize: "0.78rem", maxWidth: 150 }}
                  >
                    {item.filing_description || "—"}
                  </td>
                  <td className="text-muted" style={{ fontSize: "0.78rem" }}>
                    {item.source_name || "—"}
                  </td>
                  <td
                    style={{ whiteSpace: "nowrap", fontSize: "0.78rem" }}
                  >
                    {formatDate(item.date_published)}
                  </td>
                  <td style={{ textAlign: "center" }}>
                    {item.file_path ? (
                      <a
                        href={researchFileUrl(item.id)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={`Open ${(item.file_type || "file").toUpperCase()}`}
                        style={{ fontSize: "0.75rem", fontFamily: "var(--font-mono)", color: "var(--accent)" }}
                      >
                        {(item.file_type || "file").toUpperCase()}
                      </a>
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {onEdit && (
                      <button
                        className="btn-icon"
                        onClick={() => setEditingItem(item)}
                        title="Edit"
                        style={{ marginRight: 4 }}
                      >
                        ✎
                      </button>
                    )}
                    <button
                      className="btn-icon"
                      onClick={() => onDelete(item.id)}
                      title="Delete"
                    >
                      ✕
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ── Research Form (manual add) ──────────────────────────────────── */

interface ResearchFormProps {
  onSubmit: (data: ResearchItemCreate) => Promise<void>;
  onClose: () => void;
}

export function ResearchForm({ onSubmit, onClose }: ResearchFormProps) {
  const [title, setTitle] = useState("");
  const [researchType, setResearchType] = useState("article");
  const [url, setUrl] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [datePublished, setDatePublished] = useState("");
  const [filingType, setFilingType] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit() {
    if (!title.trim()) return;
    setSaving(true);
    await onSubmit({
      title,
      research_type: researchType,
      url: url || null,
      source_name: sourceName || null,
      date_published: displayToIso(datePublished),
      filing_type: filingType || null,
    });
    setSaving(false);
  }

  return (
    <Modal
      title="Add Research Item"
      onClose={onClose}
      actions={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            onClick={handleSubmit}
            disabled={saving}
          >
            {saving ? "Saving…" : "Add"}
          </button>
        </>
      }
    >
      <div className="form-group" style={{ marginBottom: 12 }}>
        <label className="form-label">Title *</label>
        <input
          className="form-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Proxy Statement DEF 14A"
        />
      </div>
      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group">
          <label className="form-label">Type</label>
          <select
            className="form-select"
            value={researchType}
            onChange={(e) => setResearchType(e.target.value)}
          >
            <option value="article">Article</option>
            <option value="SEC filing">SEC Filing</option>
            <option value="news">News</option>
            <option value="document">Document</option>
            <option value="note">Note</option>
          </select>
        </div>
        <div className="form-group">
          <label className="form-label">Filing Type</label>
          <input
            className="form-input"
            value={filingType}
            onChange={(e) => setFilingType(e.target.value)}
            placeholder="DEF 14A"
          />
        </div>
      </div>
      <div className="form-group" style={{ marginBottom: 12 }}>
        <label className="form-label">URL</label>
        <input
          className="form-input"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://..."
        />
      </div>
      <div className="form-row">
        <div className="form-group">
          <label className="form-label">Source</label>
          <input
            className="form-input"
            value={sourceName}
            onChange={(e) => setSourceName(e.target.value)}
            placeholder="SEC EDGAR"
          />
        </div>
        <div className="form-group">
          <label className="form-label">Date Published</label>
          <DateInput
            value={datePublished}
            onChange={setDatePublished}
          />
        </div>
      </div>
    </Modal>
  );
}

/* ── Research Edit Form ──────────────────────────────────────────── */

interface ResearchEditFormProps {
  item: ResearchItem;
  onSubmit: (data: ResearchItemUpdate) => Promise<void>;
  onClose: () => void;
}

function ResearchEditForm({ item, onSubmit, onClose }: ResearchEditFormProps) {
  const [title, setTitle] = useState(item.title);
  const [researchType, setResearchType] = useState(item.research_type);
  const [url, setUrl] = useState(item.url ?? "");
  const [sourceName, setSourceName] = useState(item.source_name ?? "");
  const [datePublished, setDatePublished] = useState(
    item.date_published ? isoToDisplay(item.date_published) : "",
  );
  const [filingType, setFilingType] = useState(item.filing_type ?? "");
  const [filingDescription, setFilingDescription] = useState(
    item.filing_description ?? "",
  );
  const [saving, setSaving] = useState(false);

  async function handleSubmit() {
    if (!title.trim()) return;
    setSaving(true);
    await onSubmit({
      title,
      research_type: researchType,
      url: url || null,
      source_name: sourceName || null,
      date_published: displayToIso(datePublished),
      filing_type: filingType || null,
      filing_description: filingDescription || null,
    });
    setSaving(false);
  }

  return (
    <Modal
      title="Edit Research Item"
      onClose={onClose}
      actions={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            onClick={handleSubmit}
            disabled={saving}
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </>
      }
    >
      <div className="form-group" style={{ marginBottom: 12 }}>
        <label className="form-label">Title *</label>
        <input
          className="form-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>
      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group">
          <label className="form-label">Type</label>
          <select
            className="form-select"
            value={researchType}
            onChange={(e) => setResearchType(e.target.value)}
          >
            <option value="article">Article</option>
            <option value="SEC filing">SEC Filing</option>
            <option value="news">News</option>
            <option value="document">Document</option>
            <option value="note">Note</option>
          </select>
        </div>
        <div className="form-group">
          <label className="form-label">Filing Type</label>
          <input
            className="form-input"
            value={filingType}
            onChange={(e) => setFilingType(e.target.value)}
            placeholder="DEF 14A"
          />
        </div>
      </div>
      <div className="form-group" style={{ marginBottom: 12 }}>
        <label className="form-label">Filing Description</label>
        <input
          className="form-input"
          value={filingDescription}
          onChange={(e) => setFilingDescription(e.target.value)}
          placeholder="Definitive Proxy Statement"
        />
      </div>
      <div className="form-group" style={{ marginBottom: 12 }}>
        <label className="form-label">URL</label>
        <input
          className="form-input"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://..."
        />
      </div>
      <div className="form-row">
        <div className="form-group">
          <label className="form-label">Source</label>
          <input
            className="form-input"
            value={sourceName}
            onChange={(e) => setSourceName(e.target.value)}
            placeholder="SEC EDGAR"
          />
        </div>
        <div className="form-group">
          <label className="form-label">Date Published</label>
          <DateInput value={datePublished} onChange={setDatePublished} />
        </div>
      </div>
    </Modal>
  );
}
