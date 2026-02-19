import { useCallback, useState } from "react";
import { useApi } from "../hooks/useApi";
import { listCalendarEvents, createCalendarEvent, deleteCalendarEvent } from "../api/calendar";
import { listDeals } from "../api/deals";
import { CalendarView, EventForm } from "../components/calendar/CalendarView";
import { ErrorAlert, LoadingSpinner } from "../components/common";
import type { CalendarEvent, CalendarEventCreate, DealListResponse } from "../types";

export default function CalendarPage() {
  const [showForm, setShowForm] = useState(false);

  const eventsFetcher = useCallback(() => listCalendarEvents(), []);
  const dealsFetcher = useCallback(() => listDeals({ status: "active" }), []);

  const { data: events, loading, error, refetch } =
    useApi<CalendarEvent[]>(eventsFetcher);
  const { data: dealsList } = useApi<DealListResponse>(dealsFetcher);

  async function handleCreate(data: CalendarEventCreate) {
    await createCalendarEvent(data);
    setShowForm(false);
    refetch();
  }

  async function handleDelete(eventId: number) {
    await deleteCalendarEvent(eventId);
    refetch();
  }

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Calendar</h1>
        <button className="btn btn-primary" onClick={() => setShowForm(true)}>
          + New Event
        </button>
      </div>

      {error && <ErrorAlert message={error} />}
      {loading && <LoadingSpinner />}
      {events && (
        <div className="card">
          <CalendarView
            events={events ?? []}
            onDelete={handleDelete}
            onAdd={() => setShowForm(true)}
          />
        </div>
      )}

      {showForm && dealsList && (
        <EventForm
          deals={dealsList.items}
          onSubmit={handleCreate}
          onClose={() => setShowForm(false)}
        />
      )}
    </div>
  );
}
