import { useState } from "react";
import type { CalendarEvent, CalendarEventCreate, Deal } from "../../types";
import { Modal, StatusBadge } from "../common";
import { daysUntil, formatDate } from "../../utils/format";

/* ── Calendar table ────────────────────────────────────────────── */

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
                      {days === 0 ? "Today" : days > 0 ? `${days}d` : `${days}d`}
                    </span>
                  )}
                </td>
                <td>
                  <strong style={{ color: "var(--accent)" }}>
                    {evt.target_ticker || "—"}
                  </strong>
                </td>
                <td>{evt.event_title}</td>
                <td>
                  {evt.event_type ? (
                    <StatusBadge status={evt.event_type} />
                  ) : (
                    "—"
                  )}
                </td>
                <td className="text-muted">
                  {evt.description
                    ? evt.description.length > 60
                      ? `${evt.description.slice(0, 60)}…`
                      : evt.description
                    : "—"}
                </td>
                <td>
                  <button
                    className="btn-icon"
                    onClick={() => onDelete(evt.id)}
                    title="Delete"
                  >
                    ✕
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

/* ── Event form ────────────────────────────────────────────────── */

interface EventFormProps {
  deals: Deal[];
  onSubmit: (data: CalendarEventCreate) => Promise<void>;
  onClose: () => void;
}

export function EventForm({ deals, onSubmit, onClose }: EventFormProps) {
  const [dealId, setDealId] = useState<number | "">(deals[0]?.id ?? "");
  const [eventDate, setEventDate] = useState("");
  const [eventTitle, setEventTitle] = useState("");
  const [eventType, setEventType] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit() {
    if (!dealId || !eventDate || !eventTitle.trim()) return;
    setSaving(true);
    await onSubmit({
      deal_id: Number(dealId),
      event_date: eventDate,
      event_title: eventTitle,
      event_type: eventType || null,
      description: description || null,
    });
    setSaving(false);
  }

  return (
    <Modal
      title="Add Calendar Event"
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
        <label className="form-label">Deal *</label>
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
      <div className="form-row" style={{ marginBottom: 12 }}>
        <div className="form-group">
          <label className="form-label">Date *</label>
          <input
            className="form-input"
            type="date"
            value={eventDate}
            onChange={(e) => setEventDate(e.target.value)}
          />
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
