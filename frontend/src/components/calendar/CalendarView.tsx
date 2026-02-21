import { useState } from "react";
import type {
  CalendarEvent,
  CalendarEventCreate,
  CalendarEventUpdate,
  Deal,
} from "../../types";
import { Modal, StatusBadge } from "../common";
import { daysUntil, formatDate } from "../../utils/format";

/* ── Date format helpers (MM/DD/YYYY <-> YYYY-MM-DD) ─────────── */

function toDisplayDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const parts = iso.slice(0, 10).split("-");
  if (parts.length !== 3) return iso;
  return `${parts[1]}/${parts[2]}/${parts[0]}`;
}

function toIsoDate(display: string): string | null {
  const match = display.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const [, mm, dd, yyyy] = match;
  const m = parseInt(mm, 10);
  const d = parseInt(dd, 10);
  const y = parseInt(yyyy, 10);
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  return `${yyyy}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
}

/* ── Calendar table (used in DealDetailPage) ──────────────────── */

interface CalendarViewProps {
  events: CalendarEvent[];
  onDelete: (eventId: number) => void;
  onAdd: () => void;
}

export function CalendarView({ events, onDelete, onAdd }: CalendarViewProps) {
  if (events.length === 0) {
    return (
      <div className="empty-state">
        <p>No calendar events.</p>
        <button
          className="btn btn-primary"
          style={{ marginTop: 12 }}
          onClick={onAdd}
        >
          + Add Event
        </button>
      </div>
    );
  }

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Days</th>
            <th>Ticker</th>
            <th>Event</th>
            <th>Type</th>
            <th>Description</th>
            <th style={{ width: 40 }} />
          </tr>
        </thead>
        <tbody>
          {events.map((evt) => {
            const days = daysUntil(evt.event_date);
            const isPast = days != null && days < 0;
            return (
              <tr key={evt.id} style={{ opacity: isPast ? 0.5 : 1 }}>
                <td>{formatDate(evt.event_date)}</td>
                <td>
                  {days != null && (
                    <span
                      style={{
                        color:
                          days <= 3
                            ? "var(--red)"
                            : days <= 14
                              ? "var(--yellow)"
                              : "var(--text-muted)",
                        fontWeight: days <= 3 ? 600 : 400,
                      }}
                    >
                      {days === 0 ? "Today" : `${days}d`}
                    </span>
                  )}
                </td>
                <td>
                  <strong style={{ color: "var(--accent)" }}>
                    {evt.target_ticker || "\u2014"}
                  </strong>
                </td>
                <td>{evt.event_title}</td>
                <td>
                  {evt.event_type ? (
                    <StatusBadge status={evt.event_type} />
                  ) : (
                    "\u2014"
                  )}
                </td>
                <td className="text-muted">
                  {evt.description
                    ? evt.description.length > 60
                      ? `${evt.description.slice(0, 60)}\u2026`
                      : evt.description
                    : "\u2014"}
                </td>
                <td>
                  <button
                    className="btn-icon"
                    onClick={() => onDelete(evt.id)}
                    title="Delete"
                  >
                    \u2715
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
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
            {saving ? "Saving\u2026" : isEdit ? "Save" : "Add"}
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
          <option value="">Select deal\u2026</option>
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
            placeholder="deadline, hearing, vote\u2026"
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
