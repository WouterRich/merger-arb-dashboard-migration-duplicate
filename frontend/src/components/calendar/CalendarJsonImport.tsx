import { useState } from "react";
import { Modal } from "../common";
import type { Deal, CalendarEventCreate } from "../../types";

/* ── Types for parsed JSON ─────────────────────────────────────── */

interface RawJsonEvent {
  event_date: string;
  event_title: string;
  event_type?: string | null;
  description?: string | null;
}

/* ── Props ──────────────────────────────────────────────────────── */

interface CalendarJsonImportProps {
  deals: Deal[];
  onImport: (events: CalendarEventCreate[]) => Promise<void>;
  onClose: () => void;
}

/* ── Validation ────────────────────────────────────────────────── */

function extractArray(raw: unknown): unknown[] | null {
  // Already an array
  if (Array.isArray(raw)) return raw;
  // Wrapped object like { "events": [...] } or { "calendar_events": [...] }
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    for (const key of Object.keys(obj)) {
      if (Array.isArray(obj[key])) return obj[key] as unknown[];
    }
  }
  return null;
}

function validateEvents(raw: unknown): {
  events: RawJsonEvent[];
  errors: string[];
} {
  const errors: string[] = [];

  const arr = extractArray(raw);
  if (!arr) {
    return {
      events: [],
      errors: ["JSON must be an array of event objects, or an object containing one (e.g. { \"events\": [...] })."],
    };
  }

  const events: RawJsonEvent[] = [];
  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    if (!item || typeof item !== "object") {
      errors.push(`Item ${i}: not an object.`);
      continue;
    }

    const obj = item as Record<string, unknown>;

    // Accept both "event_date"/"date" and "event_title"/"title" and "event_type"/"type"
    const dateVal = (obj.event_date ?? obj.date) as string | undefined;
    const titleVal = (obj.event_title ?? obj.title) as string | undefined;
    const typeVal = (obj.event_type ?? obj.type) as string | undefined;

    if (!dateVal || typeof dateVal !== "string") {
      errors.push(`Item ${i}: missing or invalid date (expected "event_date" or "date").`);
      continue;
    }
    if (!titleVal || typeof titleVal !== "string") {
      errors.push(`Item ${i}: missing or invalid title (expected "event_title" or "title").`);
      continue;
    }

    // Validate date format (loose — accept YYYY-MM-DD or ISO)
    const datePart = dateVal.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
      errors.push(
        `Item ${i}: date "${dateVal}" is not YYYY-MM-DD.`,
      );
      continue;
    }

    events.push({
      event_date: datePart,
      event_title: titleVal,
      event_type:
        typeof typeVal === "string" ? typeVal : null,
      description:
        typeof obj.description === "string" ? obj.description : null,
    });
  }

  return { events, errors };
}

/* ── Component ─────────────────────────────────────────────────── */

export function CalendarJsonImport({
  deals,
  onImport,
  onClose,
}: CalendarJsonImportProps) {
  const [json, setJson] = useState("");
  const [dealId, setDealId] = useState<number | "">(deals[0]?.id ?? "");
  const [preview, setPreview] = useState<RawJsonEvent[] | null>(null);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  function handleParse() {
    setParseErrors([]);
    setPreview(null);
    setImportError(null);

    let parsed: unknown;
    try {
      // Strip markdown code fences if present (AI often wraps in ```json)
      let cleaned = json.trim();
      if (cleaned.startsWith("```")) {
        cleaned = cleaned.replace(/^```(?:json)?\s*/, "").replace(/```\s*$/, "");
      }
      parsed = JSON.parse(cleaned);
    } catch {
      setParseErrors(["Invalid JSON — could not parse."]);
      return;
    }

    const { events, errors } = validateEvents(parsed);
    setParseErrors(errors);
    if (events.length > 0) {
      setPreview(events);
    }
  }

  async function handleImport() {
    if (!preview || !dealId) return;
    setImporting(true);
    setImportError(null);

    const payload: CalendarEventCreate[] = preview.map((evt) => ({
      deal_id: Number(dealId),
      event_date: evt.event_date,
      event_title: evt.event_title,
      event_type: evt.event_type,
      description: evt.description,
    }));

    try {
      await onImport(payload);
      onClose();
    } catch (err: unknown) {
      setImportError(
        err instanceof Error ? err.message : "Import failed. Check console.",
      );
    } finally {
      setImporting(false);
    }
  }

  return (
    <Modal
      title="Import Calendar Events from JSON"
      onClose={onClose}
      maxWidth={900}
      actions={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          {!preview ? (
            <button
              className="btn btn-primary"
              onClick={handleParse}
              disabled={!json.trim()}
            >
              Parse JSON
            </button>
          ) : (
            <button
              className="btn btn-primary"
              onClick={handleImport}
              disabled={importing || !dealId}
            >
              {importing
                ? "Importing…"
                : `Import ${preview.length} Event${preview.length !== 1 ? "s" : ""}`}
            </button>
          )}
        </>
      }
    >
      {/* Deal selector */}
      <div className="form-group" style={{ marginBottom: 12 }}>
        <label className="form-label">Target Deal *</label>
        <select
          className="form-select"
          value={dealId}
          onChange={(e) => setDealId(Number(e.target.value))}
        >
          <option value="">Select deal…</option>
          {deals.map((d) => (
            <option key={d.id} value={d.id}>
              {d.target_ticker || d.target_company}
            </option>
          ))}
        </select>
      </div>

      {/* JSON textarea */}
      {!preview && (
        <div className="form-group" style={{ marginBottom: 12 }}>
          <label className="form-label">Paste JSON array</label>
          <textarea
            className="form-textarea"
            rows={10}
            value={json}
            onChange={(e) => setJson(e.target.value)}
            placeholder={`[\n  {\n    "event_date": "2025-06-15",\n    "event_title": "HSR waiting period expires",\n    "event_type": "deadline",\n    "description": "30-day HSR initial waiting period"\n  }\n]`}
            style={{ fontFamily: "var(--font-mono)", fontSize: "0.78rem" }}
          />
          <span
            className="text-muted"
            style={{ fontSize: "0.72rem", marginTop: 4 }}
          >
            Accepts JSON from AI calendar extraction. Markdown code fences are
            stripped automatically.
          </span>
        </div>
      )}

      {/* Parse errors */}
      {parseErrors.length > 0 && (
        <div className="error-alert" style={{ marginBottom: 12 }}>
          {parseErrors.map((err, i) => (
            <div key={i}>{err}</div>
          ))}
        </div>
      )}

      {/* Import error */}
      {importError && (
        <div className="error-alert" style={{ marginBottom: 12 }}>
          {importError}
        </div>
      )}

      {/* Preview table */}
      {preview && (
        <div>
          <div
            style={{
              fontSize: "0.78rem",
              color: "var(--text-secondary)",
              marginBottom: 8,
            }}
          >
            {preview.length} event{preview.length !== 1 ? "s" : ""} parsed.
            Remove unwanted events, then click Import.
          </div>
          <div className="table-wrap" style={{ maxHeight: 300, overflowY: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Title</th>
                  <th>Type</th>
                  <th style={{ width: 36 }} />
                </tr>
              </thead>
              <tbody>
                {preview.map((evt, i) => (
                  <tr key={i}>
                    <td>{evt.event_date}</td>
                    <td>{evt.event_title}</td>
                    <td className="text-muted">{evt.event_type || "—"}</td>
                    <td>
                      <button
                        className="btn-icon"
                        title="Remove from import"
                        onClick={() => {
                          setPreview((prev) => {
                            if (!prev) return prev;
                            const next = prev.filter((_, idx) => idx !== i);
                            return next.length > 0 ? next : null;
                          });
                        }}
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button
            className="btn btn-sm"
            style={{ marginTop: 8 }}
            onClick={() => {
              setPreview(null);
              setParseErrors([]);
            }}
          >
            ← Back to editor
          </button>
        </div>
      )}
    </Modal>
  );
}
