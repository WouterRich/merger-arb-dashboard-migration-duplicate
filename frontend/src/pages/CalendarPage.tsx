import { useCallback, useMemo, useState } from "react";
import { useApi } from "../hooks/useApi";
import {
  listCalendarEvents,
  createCalendarEvent,
  updateCalendarEvent,
  deleteCalendarEvent,
} from "../api/calendar";
import { listDeals } from "../api/deals";
import { CalendarMonthGrid } from "../components/calendar/CalendarMonthGrid";
import { EventForm } from "../components/calendar/CalendarView";
import { CalendarJsonImport } from "../components/calendar/CalendarJsonImport";
import {
  ConfirmDialog,
  ErrorAlert,
  LoadingSpinner,
  StatusBadge,
} from "../components/common";
import { formatDate, daysUntil } from "../utils/format";
import type {
  CalendarEvent,
  CalendarEventCreate,
  CalendarEventUpdate,
  DealListResponse,
} from "../types";

/* ── Helpers ────────────────────────────────────────────────────── */

function uniqueEventTypes(events: CalendarEvent[]): string[] {
  const set = new Set<string>();
  for (const e of events) {
    if (e.event_type) set.add(e.event_type);
  }
  return Array.from(set).sort();
}

/* ── Page ──────────────────────────────────────────────────────── */

export default function CalendarPage() {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());

  const [showForm, setShowForm] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [bulkDeleteDealId, setBulkDeleteDealId] = useState<number | null>(null);

  // Filters
  const [filterDealId, setFilterDealId] = useState<number | "">("");
  const [filterEventType, setFilterEventType] = useState<string>("");

  // Data
  const eventsFetcher = useCallback(() => listCalendarEvents(), []);
  const dealsFetcher = useCallback(() => listDeals({ status: "active" }), []);

  const { data: allEvents, loading, error, refetch } =
    useApi<CalendarEvent[]>(eventsFetcher);
  const { data: dealsList } = useApi<DealListResponse>(dealsFetcher);

  // Filtered events (all months)
  const filteredEvents = useMemo(() => {
    if (!allEvents) return [];
    return allEvents.filter((evt) => {
      if (filterDealId && evt.deal_id !== Number(filterDealId)) return false;
      if (filterEventType && evt.event_type !== filterEventType) return false;
      return true;
    });
  }, [allEvents, filterDealId, filterEventType]);

  // Events in current month (for table below grid)
  const monthEvents = useMemo(() => {
    return filteredEvents.filter((evt) => {
      if (!evt.event_date) return false;
      const d = new Date(evt.event_date + "T00:00:00");
      return d.getFullYear() === year && d.getMonth() === month;
    });
  }, [filteredEvents, year, month]);

  const eventTypes = useMemo(
    () => uniqueEventTypes(allEvents ?? []),
    [allEvents],
  );

  const dealsInEvents = useMemo(() => {
    if (!allEvents) return [];
    const map = new Map<number, { id: number; label: string }>();
    for (const evt of allEvents) {
      if (!map.has(evt.deal_id)) {
        map.set(evt.deal_id, {
          id: evt.deal_id,
          label:
            evt.target_ticker || evt.target_company || `Deal #${evt.deal_id}`,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label),
    );
  }, [allEvents]);

  /* ── Handlers ── */

  async function handleCreate(data: CalendarEventCreate) {
    await createCalendarEvent(data);
    setShowForm(false);
    refetch();
  }

  async function handleUpdate(eventId: number, data: CalendarEventUpdate) {
    await updateCalendarEvent(eventId, data);
    setEditingEvent(null);
    refetch();
  }

  async function handleDelete(eventId: number) {
    await deleteCalendarEvent(eventId);
    refetch();
  }

  async function handleBulkImport(events: CalendarEventCreate[]) {
    for (const evt of events) {
      await createCalendarEvent(evt);
    }
    refetch();
  }

  async function handleBulkDelete() {
    if (!bulkDeleteDealId || !allEvents) return;
    const toDelete = allEvents.filter((e) => e.deal_id === bulkDeleteDealId);
    for (const evt of toDelete) {
      await deleteCalendarEvent(evt.id);
    }
    setBulkDeleteDealId(null);
    refetch();
  }

  function goPrevMonth() {
    if (month === 0) {
      setMonth(11);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  }

  function goNextMonth() {
    if (month === 11) {
      setMonth(0);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  }

  function goToday() {
    const now = new Date();
    setYear(now.getFullYear());
    setMonth(now.getMonth());
  }

  function handleClickDay(_date: Date) {
    setShowForm(true);
  }

  function handleEditEvent(evt: CalendarEvent) {
    setEditingEvent(evt);
  }

  return (
    <div>
      {/* ── Page header ── */}
      <div className="page-header">
        <h1 className="page-title">Calendar</h1>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn" onClick={() => setShowImport(true)}>
            Import JSON
          </button>
          <button
            className="btn btn-primary"
            onClick={() => setShowForm(true)}
          >
            + New Event
          </button>
        </div>
      </div>

      {/* ── Filters bar ── */}
      <div className="cal-filters">
        <select
          className="form-select"
          style={{ width: "auto", minWidth: 160, fontSize: "0.78rem" }}
          value={filterDealId}
          onChange={(e) =>
            setFilterDealId(e.target.value ? Number(e.target.value) : "")
          }
        >
          <option value="">All deals</option>
          {dealsInEvents.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>

        <div className="cal-type-pills">
          <button
            className={`cal-pill ${filterEventType === "" ? "cal-pill--active" : ""}`}
            onClick={() => setFilterEventType("")}
          >
            All
          </button>
          {eventTypes.map((t) => (
            <button
              key={t}
              className={`cal-pill ${filterEventType === t ? "cal-pill--active" : ""}`}
              onClick={() =>
                setFilterEventType(filterEventType === t ? "" : t)
              }
            >
              {t.replace(/_/g, " ")}
            </button>
          ))}
        </div>

        {filterDealId && (
          <button
            className="btn btn-sm btn-danger"
            onClick={() => setBulkDeleteDealId(Number(filterDealId))}
          >
            Delete all for deal
          </button>
        )}

        <span
          className="text-muted"
          style={{ fontSize: "0.72rem", marginLeft: "auto" }}
        >
          {monthEvents.length} event{monthEvents.length !== 1 ? "s" : ""} this
          month · {filteredEvents.length} total
        </span>
      </div>

      {error && <ErrorAlert message={error} />}
      {loading && <LoadingSpinner />}

      {/* ── Month grid ── */}
      {!loading && (
        <div className="card" style={{ marginBottom: 20 }}>
          <CalendarMonthGrid
            year={year}
            month={month}
            events={filteredEvents}
            onPrevMonth={goPrevMonth}
            onNextMonth={goNextMonth}
            onToday={goToday}
            onDeleteEvent={handleDelete}
            onEditEvent={handleEditEvent}
            onClickDay={handleClickDay}
          />
        </div>
      )}

      {/* ── Events this month table (max 10 rows visible, scrollable) ── */}
      {!loading && monthEvents.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              Events this month ({monthEvents.length})
            </h3>
          </div>
          <div className="cal-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Deal</th>
                  <th>Event</th>
                  <th>Type</th>
                  <th>Description</th>
                  <th style={{ width: 80 }} />
                </tr>
              </thead>
              <tbody>
                {monthEvents.map((evt) => {
                  const days = daysUntil(evt.event_date);
                  const isPast = days != null && days < 0;
                  return (
                    <tr key={evt.id} style={{ opacity: isPast ? 0.5 : 1 }}>
                      <td style={{ whiteSpace: "nowrap" }}>
                        {formatDate(evt.event_date)}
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
                      <td
                        className="text-muted"
                        style={{
                          maxWidth: 340,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                        title={evt.description || ""}
                      >
                        {evt.description || "—"}
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <button
                          className="btn-icon"
                          onClick={() => handleEditEvent(evt)}
                          title="Edit"
                        >
                          ✎
                        </button>
                        <button
                          className="btn-icon"
                          onClick={() => handleDelete(evt.id)}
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
        </div>
      )}

      {/* ── Add event modal ── */}
      {showForm && dealsList && (
        <EventForm
          deals={dealsList.items}
          onSubmit={handleCreate}
          onClose={() => setShowForm(false)}
        />
      )}

      {/* ── Edit event modal ── */}
      {editingEvent && dealsList && (
        <EventForm
          deals={dealsList.items}
          editEvent={editingEvent}
          onSubmit={handleCreate}
          onUpdate={handleUpdate}
          onClose={() => setEditingEvent(null)}
        />
      )}

      {/* ── JSON import modal ── */}
      {showImport && dealsList && (
        <CalendarJsonImport
          deals={dealsList.items}
          onImport={handleBulkImport}
          onClose={() => setShowImport(false)}
        />
      )}

      {/* ── Bulk delete confirm ── */}
      {bulkDeleteDealId && (
        <ConfirmDialog
          title="Bulk Delete Events"
          message="Delete all calendar events for this deal? This cannot be undone."
          confirmLabel="Delete All"
          onConfirm={handleBulkDelete}
          onCancel={() => setBulkDeleteDealId(null)}
        />
      )}
    </div>
  );
}
