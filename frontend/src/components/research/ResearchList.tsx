import { useState } from "react";
import type { ResearchItem, ResearchItemCreate } from "../../types";
import { Modal } from "../common";
import { formatDate } from "../../utils/format";

/* ── List ───────────────────────────────────────────────────────── */

interface ResearchListProps {
  items: ResearchItem[];
  onDelete: (itemId: number) => void;
  onAdd: () => void;
}

export function ResearchList({ items, onDelete, onAdd }: ResearchListProps) {
  if (items.length === 0) {
    return (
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
    );
  }

  return (
    <div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Title</th>
              <th>Type</th>
              <th>Source</th>
              <th>Date</th>
              <th>Filed</th>
              <th style={{ width: 40 }} />
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id}>
                <td>
                  {item.url ? (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {item.title}
                    </a>
                  ) : (
                    item.title
                  )}
                </td>
                <td className="text-muted">{item.research_type}</td>
                <td className="text-muted">{item.source_name || "—"}</td>
                <td>{formatDate(item.date_published)}</td>
                <td className="text-muted">{item.filing_type || "—"}</td>
                <td>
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
    </div>
  );
}

/* ── Form ───────────────────────────────────────────────────────── */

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
      date_published: datePublished || null,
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
            <option value="sec_filing">SEC Filing</option>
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
          <input
            className="form-input"
            type="date"
            value={datePublished}
            onChange={(e) => setDatePublished(e.target.value)}
          />
        </div>
      </div>
    </Modal>
  );
}
