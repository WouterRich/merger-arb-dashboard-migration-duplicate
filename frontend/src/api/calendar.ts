import api from "./client";
import type {
  CalendarEvent,
  CalendarEventCreate,
  CalendarEventUpdate,
} from "../types";

export async function listCalendarEvents(params?: {
  deal_id?: number;
  event_type?: string;
}): Promise<CalendarEvent[]> {
  const { data } = await api.get<CalendarEvent[]>("/calendar", { params });
  return data;
}

export async function createCalendarEvent(
  payload: CalendarEventCreate,
): Promise<CalendarEvent> {
  const { data } = await api.post<CalendarEvent>("/calendar", payload);
  return data;
}

export async function updateCalendarEvent(
  eventId: number,
  payload: CalendarEventUpdate,
): Promise<CalendarEvent> {
  const { data } = await api.patch<CalendarEvent>(
    `/calendar/${eventId}`,
    payload,
  );
  return data;
}

export async function deleteCalendarEvent(eventId: number): Promise<void> {
  await api.delete(`/calendar/${eventId}`);
}
