import { useState } from "react";
import type {
  CalendarEvent,
  CalendarEventCreate,
  CalendarEventUpdate,
  Deal,
} from "../../types";
import { Modal } from "../common";

/* ── Date format helpers (MM/DD/YYYY ↔ YYYY-MM-DD) ─────────── */

/** YYYY-MM-DD → MM/DD/YYYY for display. */
function toDisplayDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const parts = iso.slice(0, 10).split("-");
  if (parts.length !== 3) return iso;
  return `${parts[1]}/${parts[2]}/${parts[0]}`;
}

/** MM/DD/YYYY → YYYY-MM-DD for API. Returns null if invalid. */
function toIsoDate(display: string): string | null {
  // Accept MM/DD/YYYY or M/D/YYYY
  const match = display.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const [, mm, dd, yyyy] = match;
  const m = parseInt(mm, 10);
  const d = parseInt(dd, 10);
  const y = parseInt(yyyy, 10);
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
}

/* ── Event form (create + edit) ────────────────────────────────── */

interface EventFormProps {
  deals: Deal[];
  onSubmit: (data: CalendarEventCreate) => Promise<void>;
  onClose: () => void;
  editEvent?: CalendarEvent | null;
  onUpdate?: (eventId: number, data: CalendarEventUpdate) => Promise<void>;
}

export function EventForm({
  deals,
  onSubmit,
  onClose,
  editEvent,
  onUpdate,
}: EventFormProps) {
  const isEdit = !!editEvent;

  const [dealId, setDealId] = useState<number | "">(
    editEvent?.deal_id ?? deals[0]?.id ?? "",
  );
  const [dateDisplay, setDateDisplay] = useState(
    toDisplayDate(editEvent?.event_date),
  );
  const [eventTitle, setEventTitle] = useState(editEvent?.event_title ?? "");
  const [eventType, setEventType] = useState(editEvent?.event_type ?? "");
  const [description, setDescription] = useState(
    editEvent?.description ?? "",
  );
  const [saving, setSaving] = useState(false);
  const [dateError, setDateError] = useState<string | null>(null);

  async function handleSubmit() {
    const isoDate = toIsoDate(dateDisplay);
    if (!isoDate) {
      setDateError("Enter date as MM/DD/YYYY");
      return;
    }
    setDateError(null);

    if (!dealId || !eventTitle.trim()) return;
    setSaving(true);

    if (isEdit && onUpdate && editEvent) {
      await onUpdate(editEvent.id, {
        event_date: isoDate,
        event_title: eventTitle,
        event_type: eventType || null,
        description: description || null,
      });
    } else {
      await onSubmit({
        deal_id: Number(dealId),
        event_date: isoDate,
        event_title: eventTitle,
        event_type: eventType || null,
        description: description || null,
      });
    }
    setSaving(false);
  }

  return (
    <Modal
      title={isEdit ? "Edit Calendar Event" : "Add Calendar Event"}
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
            {saving ? "Saving…" : isEdit ? "Save" : "Add"}
          </button>
        </>
      }
    >
      <div className="form-group" style={{ marginBottom: 12 }}>
        <label className="form-label">Deal *</label>
        <select
          className="form-select"
          value={dealId}
          onChange={(e) => setDealId(Number(e.target.value))}
          disabled={isEdit}
        >
          <option value="">Select deal…</option>
          {deals.map((d) => (
            <option key={d.id} value={d.id}>
              {d.target_ticker || d.target_company}
            </option>
          ))}
        </select>
      </div>
      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group">
          <label className="form-label">Date * (MM/DD/YYYY)</label>
          <input
            className="form-input"
            type="text"
            value={dateDisplay}
            onChange={(e) => {
              setDateDisplay(e.target.value);
              setDateError(null);
            }}
            placeholder="MM/DD/YYYY"
          />
          {dateError && (
            <span style={{ color: "var(--red)", fontSize: "0.72rem", marginTop: 2 }}>
              {dateError}
            </span>
          )}
        </div>
        <div className="form-group">
          <label className="form-label">Type</label>
          <input
            className="form-input"
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
            placeholder="deadline, hearing, vote…"
          />
        </div>
      </div>
      <div className="form-group" style={{ marginBottom: 12 }}>
        <label className="form-label">Title *</label>
        <input
          className="form-input"
          value={eventTitle}
          onChange={(e) => setEventTitle(e.target.value)}
          placeholder="DOJ review deadline"
        />
      </div>
      <div className="form-group">
        <label className="form-label">Description</label>
        <textarea
          className="form-textarea"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>
    </Modal>
  );
}
