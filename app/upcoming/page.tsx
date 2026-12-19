"use client";

import { useMemo } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { addDays, format, startOfDay } from "date-fns";
import { Bell, BellRing, ChevronRight, Clock3, Inbox, Plus } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ServiceLogo } from "@/components/ui/ServiceLogo";
import { buildCalendarEvents } from "@/lib/calculations/calendar";
import { formatMoney } from "@/lib/calculations/billing";
import { formatRelativeDays, safeParseDate } from "@/lib/calculations/dates";

export default function UpcomingPage() {
  const { subscriptions, notificationPrefs } = useApp();

  const now = useMemo(() => startOfDay(new Date()), []);
  const endHorizon = useMemo(() => addDays(now, 90), [now]);

  const upcomingEvents = useMemo(() => {
    const events = buildCalendarEvents(subscriptions, now, endHorizon, {
      start: false,
      renewal: true,
      end: true,
    });
    return events.filter((e) => e.status === "active");
  }, [subscriptions, now, endHorizon]);

  const next30Count = useMemo(() => {
    const limit = format(addDays(now, 30), "yyyy-MM-dd");
    return upcomingEvents.filter((e) => e.date <= limit).length;
  }, [upcomingEvents, now]);

  const next7Count = useMemo(() => {
    const limit = format(addDays(now, 7), "yyyy-MM-dd");
    return upcomingEvents.filter((e) => e.date <= limit).length;
  }, [upcomingEvents, now]);

  return (
    <div className="upcoming-page">
      <div className="page-head">
        <div>
          <span className="page-eyebrow">NEXT 90 DAYS</span>
          <h1>Upcoming</h1>
        </div>
        <Link href="/settings/notifications" className="btn btn-outline btn-sm">
          <Bell size={15} />
          <span>Reminders: {notificationPrefs.enabled ? "On" : "Off"}</span>
        </Link>
      </div>

      <div className="upcoming-stats-grid">
        <div className="stat-card">
          <BellRing size={19} />
          <div>
            <strong>{next7Count}</strong>
            <span>Due in 7 days</span>
          </div>
        </div>
        <div className="stat-card">
          <Clock3 size={19} />
          <div>
            <strong>{next30Count}</strong>
            <span>Due in 30 days</span>
          </div>
        </div>
      </div>

      {upcomingEvents.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <Inbox size={26} />
          </div>
          <h3>Nothing due soon</h3>
          <p>No active renewals, trial endings, or expiries are scheduled in the next 90 days.</p>
          <Link href="/subscriptions/new" className="btn btn-primary">
            <Plus size={16} /> Add subscription
          </Link>
        </div>
      ) : (
        <div className="timeline-surface">
          {upcomingEvents.map((ev, idx) => {
            const parsed = safeParseDate(ev.date);
            const dotClass =
              ev.type === "renewal"
                ? "dot-renewal"
                : ev.type === "trial_end"
                ? "dot-trial"
                : "dot-end";
            const typeText =
              ev.type === "renewal"
                ? ev.isProjected
                  ? "Projected renewal"
                  : "Renewal"
                : ev.type === "trial_end"
                ? "Trial ends"
                : "Expires";

            return (
              <motion.div
                key={ev.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: Math.min(idx * 0.025, 0.25) }}
              >
                <Link href={`/subscriptions/${ev.subscriptionId}`} className="timeline-row">
                  <div className="timeline-date">
                    <strong>{parsed ? format(parsed, "d") : "—"}</strong>
                    <span>{parsed ? format(parsed, "MMM") : ""}</span>
                  </div>
                  <div className="timeline-rail">
                    <span className={`timeline-dot ${dotClass}`} />
                  </div>
                  <ServiceLogo
                    name={ev.subscriptionName}
                    logo={ev.logo}
                    logoUrl={ev.logoUrl}
                    icon={ev.icon}
                    domain={ev.domain}
                    color={ev.color}
                    size="sm"
                  />
                  <div className="timeline-copy">
                    <strong>{ev.subscriptionName}</strong>
                    <span>
                      {typeText} · {formatRelativeDays(ev.date, now)}
                      {ev.price !== undefined ? ` · ${formatMoney(ev.price, ev.currency)}` : ""}
                    </span>
                  </div>
                  <ChevronRight size={16} className="muted-icon" />
                </Link>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
