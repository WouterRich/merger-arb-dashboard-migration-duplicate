import { useMemo } from "react";
import type { CalendarEvent } from "../../types";

/* ── Helpers ───────────────────────────────────────────────────── */

function toLocalDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function eventTypeClass(type: string | null): string {
  if (!type) return "other";
  switch (type.toLowerCase()) {
    case "regulatory":
    case "regulatory_filing":
    case "regulatory_deadline":
    case "regulatory_decision":
      return "regulatory";
    case "regulatory_deadline_past":
      return "other";
    case "deadline":
      return "deadline";
    case "filing":
      return "filing";
    case "shareholder":
    case "shareholder_vote":
    case "vote":
      return "shareholder";
    case "closing":
    case "expected_close":
      return "closing";
    case "court":
    case "hearing":
      return "court";
    case "earnings":
      return "earnings";
    case "announcement":
      return "announcement";
    default:
      return "other";
  }
}

function isToday(d: Date): boolean {
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

interface DayCell {
  date: Date;
  inMonth: boolean;
}

function buildGrid(year: number, month: number): DayCell[] {
  const firstOfMonth = new Date(year, month, 1);
  const startDow = (firstOfMonth.getDay() + 6) % 7;
  const cells: DayCell[] = [];

  for (let i = startDow - 1; i >= 0; i--) {
    cells.push({ date: new Date(year, month, -i), inMonth: false });
  }

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push({ date: new Date(year, month, d), inMonth: true });
  }

  const targetCells = cells.length > 35 ? 42 : 35;
  while (cells.length < targetCells) {
    const nextDay = cells.length - startDow - daysInMonth + 1;
    cells.push({ date: new Date(year, month + 1, nextDay), inMonth: false });
  }

  return cells;
}

/* ── Props ──────────────────────────────────────────────────────── */

interface CalendarMonthGridProps {
  year: number;
  month: number;
  events: CalendarEvent[];
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onToday: () => void;
  onDeleteEvent: (eventId: number) => void;
  onEditEvent: (event: CalendarEvent) => void;
  onClickDay?: (date: Date) => void;
}

/* ── Component ─────────────────────────────────────────────────── */

export function CalendarMonthGrid({
  year,
  month,
  events,
  onPrevMonth,
  onNextMonth,
  onToday,
  onDeleteEvent,
  onEditEvent,
  onClickDay,
}: CalendarMonthGridProps) {
  const grid = useMemo(() => buildGrid(year, month), [year, month]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const evt of events) {
      if (!evt.event_date) continue;
      const key = evt.event_date.slice(0, 10);
      const list = map.get(key) ?? [];
      list.push(evt);
      map.set(key, list);
    }
    return map;
  }, [events]);

  const todayObj = new Date();
  const isCurrentMonth =
    todayObj.getFullYear() === year && todayObj.getMonth() === month;

  return (
    <div className="cal-grid-wrap">
      {/* ── Month nav ── */}
      <div className="cal-nav">
        <div className="cal-nav-left">
          <button className="btn btn-sm" onClick={onPrevMonth}>← Prev</button>
          <h2 className="cal-month-title">
            {MONTH_NAMES[month]} {year}
          </h2>
          <button className="btn btn-sm" onClick={onNextMonth}>Next →</button>
        </div>
        <button
          className="btn btn-sm"
          onClick={onToday}
          disabled={isCurrentMonth}
        >
          Today
        </button>
      </div>

      {/* ── Weekday headers ── */}
      <div className="cal-grid cal-grid-header">
        {WEEKDAYS.map((d) => (
          <div key={d} className="cal-weekday">{d}</div>
        ))}
      </div>

      {/* ── Day cells ── */}
      <div className="cal-grid cal-grid-body">
        {grid.map((cell, idx) => {
          const dateKey = toLocalDateKey(cell.date);
          const dayEvents = eventsByDate.get(dateKey) ?? [];
          const today = isToday(cell.date);
          const weekend = cell.date.getDay() === 0 || cell.date.getDay() === 6;

          return (
            <div
              key={idx}
              className={[
                "cal-day",
                !cell.inMonth && "cal-day--outside",
                today && "cal-day--today",
                weekend && cell.inMonth && "cal-day--weekend",
              ]
                .filter(Boolean)
                .join(" ")}
              onClick={() => cell.inMonth && onClickDay?.(cell.date)}
            >
              <span className={`cal-day-num ${today ? "cal-day-num--today" : ""}`}>
                {cell.date.getDate()}
              </span>

              {/* Scrollable event list — fixed height shows ~3, scrolls for more */}
              <div className="cal-day-events">
                {dayEvents.map((evt) => (
                  <div
                    key={evt.id}
                    className={`cal-evt cal-evt--${eventTypeClass(evt.event_type)}`}
                    title={`${evt.target_ticker || ""} — ${evt.event_title}${evt.description ? "\n" + evt.description : ""}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onEditEvent(evt);
                    }}
                  >
                    <span className="cal-evt-text">
                      {evt.target_ticker ? `${evt.target_ticker}: ` : ""}
                      {evt.event_title}
                    </span>
                    <button
                      className="cal-evt-del"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteEvent(evt.id);
                      }}
                      title="Delete"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
