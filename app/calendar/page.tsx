"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  addDays,
  addMonths,
  addYears,
  eachDayOfInterval,
  eachMonthOfInterval,
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  isSameDay,
  isSameMonth,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
} from "date-fns";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ServiceLogo } from "@/components/ui/ServiceLogo";
import { buildCalendarEvents, buildMonthEventsMap } from "@/lib/calculations/calendar";
import { formatMoney } from "@/lib/calculations/billing";
import { formatDisplayDate, formatDateISO } from "@/lib/calculations/dates";
import type { CalendarEvent, CalendarEventType } from "@/types/subscription";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function eventTypeLabel(ev: CalendarEvent): string {
  switch (ev.type) {
    case "start":
      return "Start date";
    case "renewal":
      return ev.isProjected ? "Projected renewal" : "Renewal";
    case "end":
      return "Expires";
    case "cancelled":
      return "Cancelled";
    case "trial_end":
      return "Trial ends";
    default:
      return "Event";
  }
}

function eventDotClass(type: CalendarEventType): string {
  switch (type) {
    case "start":
      return "cal-dot-start";
    case "renewal":
      return "cal-dot-renewal";
    case "end":
      return "cal-dot-end";
    case "trial_end":
      return "cal-dot-trial";
    case "cancelled":
      return "cal-dot-cancelled";
    default:
      return "cal-dot-renewal";
  }
}

export default function CalendarPage() {
  const { subscriptions } = useApp();

  const today = useMemo(() => startOfDay(new Date()), []);
  const [viewMode, setViewMode] = useState<"month" | "year">("month");
  const [cursorDate, setCursorDate] = useState<Date>(() => startOfMonth(new Date()));
  const [selectedDate, setSelectedDate] = useState<Date>(() => startOfDay(new Date()));
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const [filters, setFilters] = useState<{
    start: boolean;
    renewal: boolean;
    end: boolean;
  }>({ start: true, renewal: true, end: true });

  const allOn = filters.start && filters.renewal && filters.end;

  const toggleAll = () => {
    setFilters({ start: true, renewal: true, end: true });
  };

  const toggleFilter = (key: "start" | "renewal" | "end") => {
    setFilters((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!next.start && !next.renewal && !next.end) {
        return { start: true, renewal: true, end: true };
      }
      return next;
    });
  };

  const gridDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(cursorDate), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(cursorDate), { weekStartsOn: 1 });
    return eachDayOfInterval({ start, end });
  }, [cursorDate]);

  const monthEventsMap = useMemo(
    () => buildMonthEventsMap(subscriptions, cursorDate, filters),
    [subscriptions, cursorDate, filters]
  );

  const yearEventsMap = useMemo(() => {
    if (viewMode !== "year") return new Map<string, CalendarEvent[]>();
    const start = startOfYear(cursorDate);
    const end = endOfYear(cursorDate);
    const list = buildCalendarEvents(subscriptions, start, end, filters);
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of list) {
      const key = ev.date.slice(0, 7); // yyyy-MM
      const bucket = map.get(key);
      if (bucket) bucket.push(ev);
      else map.set(key, [ev]);
    }
    return map;
  }, [subscriptions, cursorDate, filters, viewMode]);

  const selectedKey = formatDateISO(selectedDate);
  const selectedDayEvents = useMemo(
    () => monthEventsMap.get(selectedKey) || [],
    [monthEventsMap, selectedKey]
  );

  const upcomingTimeline = useMemo(() => {
    const start = today;
    const end = addDays(today, 90);
    return buildCalendarEvents(subscriptions, start, end, filters).slice(0, 20);
  }, [subscriptions, today, filters]);

  const handleSelectDay = (day: Date) => {
    setSelectedDate(day);
    if (!isSameMonth(day, cursorDate)) {
      setCursorDate(startOfMonth(day));
    }
    if (typeof window !== "undefined" && window.innerWidth <= 900) {
      setMobileSheetOpen(true);
    }
  };

  const goToday = () => {
    setCursorDate(startOfMonth(today));
    setSelectedDate(today);
  };

  const stepPrev = () => {
    setCursorDate((d) => (viewMode === "year" ? addYears(d, -1) : addMonths(d, -1)));
  };

  const stepNext = () => {
    setCursorDate((d) => (viewMode === "year" ? addYears(d, 1) : addMonths(d, 1)));
  };

  const renderEventsContent = () => {
    if (selectedDayEvents.length === 0) {
      return (
        <div className="cal-panel-empty">
          <CalendarDays size={22} />
          <p>No subscriptions scheduled for this day.</p>
        </div>
      );
    }

    return (
      <div className="cal-panel-list">
        {selectedDayEvents.map((ev) => (
          <Link
            key={ev.id}
            href={`/subscriptions/${ev.subscriptionId}`}
            className="cal-panel-event-card"
            onClick={() => setMobileSheetOpen(false)}
          >
            <ServiceLogo
              name={ev.subscriptionName}
              logo={ev.logo}
              logoUrl={ev.logoUrl}
              icon={ev.icon}
              domain={ev.domain}
              color={ev.color}
              size="sm"
            />
            <div className="cal-panel-event-copy">
              <strong>{ev.subscriptionName}</strong>
              <span className="cal-panel-event-meta">
                <i className={`cal-dot ${eventDotClass(ev.type)}`} />
                {eventTypeLabel(ev)}
                {ev.price !== undefined ? ` — ${formatMoney(ev.price, ev.currency)}` : ""}
              </span>
            </div>
            <ChevronRight size={15} className="muted-icon" />
          </Link>
        ))}
      </div>
    );
  };

  return (
    <div className="calendar-page">
      <div className="page-head">
        <div>
          <span className="page-eyebrow">SUBSCRIPTION TIMELINE</span>
          <h1>Calendar</h1>
        </div>
        <div className="cal-head-actions">
          <button className="btn btn-outline btn-xs" onClick={goToday}>
            Today
          </button>
          <div className="segmented-pill compact" role="tablist" aria-label="Calendar view mode">
            {(["month", "year"] as const).map((mode) => (
              <button
                key={mode}
                role="tab"
                aria-selected={viewMode === mode}
                className={`segmented-btn ${viewMode === mode ? "active" : ""}`}
                onClick={() => setViewMode(mode)}
              >
                {viewMode === mode && (
                  <motion.span
                    layoutId="cal-view-pill"
                    className="segmented-active-bg"
                    transition={{ type: "spring", stiffness: 450, damping: 35 }}
                  />
                )}
                <span>{mode === "month" ? "Month" : "Year"}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Filter Chips */}
      <div className="cal-filters" role="group" aria-label="Filter calendar events">
        <button
          className={`cal-filter-chip ${allOn ? "active" : ""}`}
          onClick={toggleAll}
        >
          All events
        </button>
        <button
          className={`cal-filter-chip ${filters.start ? "active" : ""}`}
          onClick={() => toggleFilter("start")}
        >
          <i className="cal-dot cal-dot-start" />
          Start dates
        </button>
        <button
          className={`cal-filter-chip ${filters.renewal ? "active" : ""}`}
          onClick={() => toggleFilter("renewal")}
        >
          <i className="cal-dot cal-dot-renewal" />
          Renewals
        </button>
        <button
          className={`cal-filter-chip ${filters.end ? "active" : ""}`}
          onClick={() => toggleFilter("end")}
        >
          <i className="cal-dot cal-dot-end" />
          End / Expiry
        </button>
      </div>

      {viewMode === "month" ? (
        <div className="calendar-layout">
          <section className="calendar-card">
            <div className="cal-nav-row">
              <button className="icon-btn" onClick={stepPrev} aria-label="Previous month">
                <ChevronLeft size={18} />
              </button>
              <h2>{format(cursorDate, "MMMM yyyy")}</h2>
              <button className="icon-btn" onClick={stepNext} aria-label="Next month">
                <ChevronRight size={18} />
              </button>
            </div>

            <div className="cal-weekdays">
              {WEEKDAYS.map((w) => (
                <span key={w}>{w}</span>
              ))}
            </div>

            <div className="cal-grid">
              {gridDays.map((day) => {
                const key = formatDateISO(day);
                const dayEvents = monthEventsMap.get(key) || [];
                const isToday = isSameDay(day, today);
                const isSelected = isSameDay(day, selectedDate);
                const outside = !isSameMonth(day, cursorDate);

                return (
                  <button
                    key={key}
                    onClick={() => handleSelectDay(day)}
                    className={`cal-day-cell ${outside ? "is-outside" : ""} ${
                      isToday ? "is-today" : ""
                    } ${isSelected ? "is-selected" : ""}`}
                    aria-label={`${format(day, "d MMMM yyyy")}${
                      dayEvents.length ? `, ${dayEvents.length} events` : ""
                    }`}
                  >
                    <span className="cal-day-num">{format(day, "d")}</span>

                    {/* Desktop compact chips */}
                    <div className="cal-day-events-desktop">
                      {dayEvents.slice(0, 2).map((ev) => (
                        <span
                          key={ev.id}
                          className={`cal-event-chip ${ev.isProjected ? "projected" : ""}`}
                        >
                          <i className={`cal-dot ${eventDotClass(ev.type)}`} />
                          <span className="cal-event-text">{ev.subscriptionName}</span>
                        </span>
                      ))}
                      {dayEvents.length > 2 && (
                        <span className="cal-more-count">+{dayEvents.length - 2} more</span>
                      )}
                    </div>

                    {/* Mobile indicator dots */}
                    {dayEvents.length > 0 && (
                      <div className="cal-day-dots-mobile">
                        {dayEvents.slice(0, 3).map((ev) => (
                          <i key={ev.id} className={`cal-dot ${eventDotClass(ev.type)}`} />
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="cal-legend">
              <span>
                <i className="cal-dot cal-dot-start" /> Start
              </span>
              <span>
                <i className="cal-dot cal-dot-renewal" /> Renewal
              </span>
              <span>
                <i className="cal-dot cal-dot-end" /> End / Expiry
              </span>
              <span>
                <i className="cal-dot cal-dot-cancelled" /> Cancelled
              </span>
            </div>
          </section>

          {/* Desktop Right Event Details Panel */}
          <aside className="cal-side-panel">
            <span className="card-eyebrow">SELECTED DATE</span>
            <h2>{format(selectedDate, "MMMM d, yyyy")}</h2>
            <p className="cal-panel-sub">
              {selectedDayEvents.length === 0
                ? "Quiet day"
                : `${selectedDayEvents.length} scheduled ${
                    selectedDayEvents.length === 1 ? "event" : "events"
                  }`}
            </p>
            {renderEventsContent()}
          </aside>
        </div>
      ) : (
        /* Year Overview */
        <section className="calendar-card">
          <div className="cal-nav-row">
            <button className="icon-btn" onClick={stepPrev} aria-label="Previous year">
              <ChevronLeft size={18} />
            </button>
            <h2>{format(cursorDate, "yyyy")}</h2>
            <button className="icon-btn" onClick={stepNext} aria-label="Next year">
              <ChevronRight size={18} />
            </button>
          </div>

          <div className="cal-year-grid">
            {eachMonthOfInterval({
              start: startOfYear(cursorDate),
              end: endOfYear(cursorDate),
            }).map((m) => {
              const key = format(m, "yyyy-MM");
              const events = yearEventsMap.get(key) || [];
              const renewalCount = events.filter((e) => e.type === "renewal").length;
              const startCount = events.filter((e) => e.type === "start").length;
              const endCount = events.filter(
                (e) => e.type === "end" || e.type === "trial_end" || e.type === "cancelled"
              ).length;
              const isCurrentMonth = isSameMonth(m, today);

              return (
                <button
                  key={key}
                  className={`cal-year-tile ${isCurrentMonth ? "current" : ""}`}
                  onClick={() => {
                    setCursorDate(m);
                    setViewMode("month");
                  }}
                >
                  <div className="cal-year-tile-head">
                    <strong>{format(m, "MMMM")}</strong>
                    <span>{events.length}</span>
                  </div>
                  <div className="cal-year-tile-dots">
                    {startCount > 0 && (
                      <span>
                        <i className="cal-dot cal-dot-start" /> {startCount} start
                      </span>
                    )}
                    {renewalCount > 0 && (
                      <span>
                        <i className="cal-dot cal-dot-renewal" /> {renewalCount} renewal
                      </span>
                    )}
                    {endCount > 0 && (
                      <span>
                        <i className="cal-dot cal-dot-end" /> {endCount} end
                      </span>
                    )}
                    {events.length === 0 && <span className="muted-text">No events</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Upcoming Timeline Below Calendar */}
      <section className="cal-upcoming-section">
        <div className="section-header-row">
          <div>
            <span className="card-eyebrow">CHRONOLOGICAL</span>
            <h2>Upcoming</h2>
          </div>
          <Link href="/upcoming" className="text-link">
            Full view <ChevronRight size={15} />
          </Link>
        </div>

        {upcomingTimeline.length === 0 ? (
          <div className="history-empty">No upcoming events match your current filters.</div>
        ) : (
          <div className="list-surface">
            {upcomingTimeline.map((ev) => (
              <Link
                key={ev.id}
                href={`/subscriptions/${ev.subscriptionId}`}
                className="cal-timeline-row"
              >
                <div className="cal-timeline-date">{formatDisplayDate(ev.date, "MMM dd")}</div>
                <i className={`cal-dot ${eventDotClass(ev.type)}`} />
                <div className="cal-timeline-body">
                  <strong>{ev.subscriptionName}</strong>
                  <span>
                    {eventTypeLabel(ev)}
                    {ev.price !== undefined ? ` — ${formatMoney(ev.price, ev.currency)}` : ""}
                  </span>
                </div>
                <ChevronRight size={15} className="muted-icon" />
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Mobile Selected-Date Bottom Sheet */}
      <AnimatePresence>
        {mobileSheetOpen && (
          <motion.div
            className="modal-backdrop mobile-only-sheet"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMobileSheetOpen(false)}
          >
            <motion.div
              className="sheet-modal"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", stiffness: 400, damping: 36 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sheet-handle" />
              <div className="sheet-head">
                <div>
                  <span className="card-eyebrow">SELECTED DATE</span>
                  <h2>{format(selectedDate, "MMMM d, yyyy")}</h2>
                </div>
                <button
                  className="icon-btn"
                  onClick={() => setMobileSheetOpen(false)}
                  aria-label="Close date details"
                >
                  <X size={18} />
                </button>
              </div>
              {renderEventsContent()}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
