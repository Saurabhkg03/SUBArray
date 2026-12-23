"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { format } from "date-fns";
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  ChevronRight,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ServiceLogo } from "@/components/ui/ServiceLogo";
import {
  calculateDueInMonth,
  cycleLabel,
  formatMoney,
  getNextUpcomingDate,
  groupTotalsByCurrency,
  sortBySoonest,
} from "@/lib/calculations/billing";
import { daysUntilDate, formatDisplayDate, formatRelativeDays } from "@/lib/calculations/dates";
import { CURRENCIES } from "@/data/services-catalogue";
import { DEFAULT_HOME_ORDER } from "@/services/settings-service";
import type { CurrencyCode, HomeSectionId } from "@/types/subscription";

const SECTION_LABELS: Record<HomeSectionId, string> = {
  overview: "Monthly overview",
  comingUp: "Coming up card",
  shortcuts: "Subscriptions & Calendar shortcuts",
  upcomingList: "Upcoming renewals list",
};

export default function HomePage() {
  const {
    user,
    subscriptions,
    loadingSubscriptions,
    profileSettings,
    dashboardPrefs,
    updateProfileSettings,
    updateDashboardPrefs,
    loadDemoData,
    toast,
  } = useApp();

  const [showEditHome, setShowEditHome] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);

  const now = useMemo(() => new Date(), []);
  const monthName = format(now, "MMMM");
  const displayCurrency = profileSettings.currency || "INR";

  const dueThisMonth = useMemo(
    () => calculateDueInMonth(subscriptions, now),
    [subscriptions, now]
  );

  const monthlyEquivalentTotals = useMemo(
    () => groupTotalsByCurrency(subscriptions, "month"),
    [subscriptions]
  );

  const activeSubs = useMemo(
    () => subscriptions.filter((s) => s.status === "active"),
    [subscriptions]
  );

  const soonest = useMemo(() => sortBySoonest(activeSubs), [activeSubs]);
  const nextSub = soonest[0] || null;
  const nextDate = nextSub ? getNextUpcomingDate(nextSub) : null;
  const nextDaysLeft = nextDate ? daysUntilDate(nextDate, now) : null;
  const hasDueWithin30 = nextDaysLeft !== null && nextDaysLeft <= 30;

  const displayDueTotal = useMemo(() => {
    const exact = dueThisMonth.byCurrency.find((c) => c.currency === displayCurrency);
    if (exact) return exact.total;
    return dueThisMonth.byCurrency[0]?.total ?? 0;
  }, [dueThisMonth, displayCurrency]);

  const activeTotalCurrency =
    dueThisMonth.byCurrency.find((c) => c.currency === displayCurrency)?.currency ||
    dueThisMonth.byCurrency[0]?.currency ||
    displayCurrency;

  const greetingName =
    user?.displayName?.split(" ")[0] ||
    profileSettings.displayName?.split(" ")[0] ||
    "";

  const hour = now.getHours();
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const visibleSections = dashboardPrefs.sectionOrder.filter(
    (id) => !dashboardPrefs.hiddenSections.includes(id)
  );

  const moveSection = async (index: number, direction: -1 | 1) => {
    const order = [...dashboardPrefs.sectionOrder];
    const target = index + direction;
    if (target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target], order[index]];
    await updateDashboardPrefs({ sectionOrder: order });
  };

  const toggleSection = async (id: HomeSectionId) => {
    const hidden = new Set(dashboardPrefs.hiddenSections);
    if (hidden.has(id)) hidden.delete(id);
    else hidden.add(id);
    await updateDashboardPrefs({ hiddenSections: Array.from(hidden) });
  };

  const resetHomeLayout = async () => {
    await updateDashboardPrefs({
      sectionOrder: DEFAULT_HOME_ORDER,
      hiddenSections: [],
    });
    toast("Default home layout restored");
  };

  const handleLoadDemo = async () => {
    setLoadingDemo(true);
    try {
      await loadDemoData();
      toast("Sample subscriptions added");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not load sample data", "error");
    } finally {
      setLoadingDemo(false);
    }
  };

  const renderSection = (id: HomeSectionId) => {
    if (id === "overview") {
      return (
        <motion.section
          key="overview"
          className="hero-overview-card"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28 }}
        >
          <div className="hero-overview-top">
            <span className="hero-label">Still to pay in {monthName}</span>
            <select
              className="currency-select-pill"
              aria-label="Display currency"
              value={displayCurrency}
              onChange={(e) =>
                updateProfileSettings({ currency: e.target.value as CurrencyCode })
              }
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol})
                </option>
              ))}
            </select>
          </div>

          <div className="hero-amount">
            {loadingSubscriptions ? (
              <span className="skeleton skeleton-amount" />
            ) : (
              formatMoney(displayDueTotal, activeTotalCurrency)
            )}
          </div>

          <div className="hero-meta-row">
            <span className="hero-subtitle">
              {dueThisMonth.renewalCount === 0
                ? `No charges in ${monthName}`
                : dueThisMonth.renewalCount === 1
                ? `1 subscription renewal this month`
                : `${dueThisMonth.renewalCount} subscription renewals this month`}
            </span>

            {dueThisMonth.paidByCurrency.map((entry) => (
              <span key={entry.currency} className="hero-paid-badge">
                {formatMoney(entry.total, entry.currency)} marked paid
              </span>
            ))}
          </div>

          {dueThisMonth.byCurrency.length > 1 && (
            <div className="hero-multi-currency">
              {dueThisMonth.byCurrency
                .filter((c) => c.currency !== activeTotalCurrency)
                .map((c) => (
                  <span key={c.currency}>+ {formatMoney(c.total, c.currency)}</span>
                ))}
            </div>
          )}
        </motion.section>
      );
    }

    if (id === "comingUp") {
      return (
        <motion.div
          key="comingUp"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.04 }}
        >
          <Link href="/upcoming" className="coming-up-card">
            <div className="coming-up-icon">
              <CalendarDays size={22} strokeWidth={1.9} />
            </div>
            <div className="coming-up-body">
              <span className="card-eyebrow">Coming up</span>
              {nextSub && nextDate ? (
                <>
                  <h3>
                    {hasDueWithin30
                      ? `${nextSub.name} ${nextSub.isFreeTrial ? "trial ends" : "renews"} ${
                          nextDaysLeft === 0
                            ? "today"
                            : nextDaysLeft === 1
                            ? "tomorrow"
                            : nextDaysLeft !== null && nextDaysLeft < 0
                            ? `${Math.abs(nextDaysLeft)}d ago`
                            : `in ${nextDaysLeft} days`
                        }.`
                      : "Nothing due in the next 30 days."}
                  </h3>
                  <p>
                    {hasDueWithin30
                      ? `${formatDisplayDate(nextDate)} · ${formatMoney(nextSub.price, nextSub.currency)}`
                      : `Next: ${nextSub.name} on ${formatDisplayDate(nextDate)}`}
                  </p>
                </>
              ) : (
                <>
                  <h3>Nothing due in the next 30 days.</h3>
                  <p>Add a subscription to start tracking renewals and expiries.</p>
                </>
              )}
            </div>
            <ChevronRight className="card-chevron" size={20} />
          </Link>
        </motion.div>
      );
    }

    if (id === "shortcuts") {
      const monthlyHeadline = monthlyEquivalentTotals[0];
      return (
        <motion.section
          key="shortcuts"
          className="shortcut-grid"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.08 }}
        >
          <Link href="/subscriptions" className="shortcut-card">
            <div className="shortcut-top-row">
              <div className="shortcut-logo-stack">
                {activeSubs.slice(0, 4).map((s) => (
                  <ServiceLogo
                    key={s.id}
                    name={s.name}
                    logo={s.logo}
                    logoUrl={s.logoUrl}
                    icon={s.icon}
                    domain={s.domain}
                    color={s.color}
                    size="sm"
                  />
                ))}
                <span className="shortcut-plus-dot">
                  <Plus size={14} />
                </span>
              </div>
              <ChevronRight className="shortcut-arrow" size={18} />
            </div>
            <div className="shortcut-copy">
              <span className="card-eyebrow">SUBSCRIPTIONS</span>
              <h3>Manage all your subscriptions</h3>
              <p>
                {activeSubs.length} active
                {monthlyHeadline
                  ? ` · ${formatMoney(monthlyHeadline.total, monthlyHeadline.currency)} / mo avg`
                  : ""}
              </p>
            </div>
          </Link>

          <Link href="/calendar" className="shortcut-card shortcut-card-calendar">
            <div className="shortcut-top-row">
              <div className="mini-cal-widget" aria-hidden="true">
                <span className="mini-cal-month">{format(now, "MMM").toUpperCase()}</span>
                <strong className="mini-cal-day">{format(now, "d")}</strong>
                <span className="mini-cal-weekday">{format(now, "EEE")}</span>
              </div>
              <ChevronRight className="shortcut-arrow" size={18} />
            </div>
            <div className="shortcut-copy">
              <span className="card-eyebrow">CALENDAR</span>
              <h3>See what&apos;s starting and ending</h3>
              <p>Track starts, renewals, and expiry dates visually</p>
            </div>
          </Link>
        </motion.section>
      );
    }

    if (id === "upcomingList") {
      if (soonest.length === 0) return null;
      return (
        <motion.section
          key="upcomingList"
          className="home-upcoming-section"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.12 }}
        >
          <div className="section-header-row">
            <div>
              <span className="card-eyebrow">UP NEXT</span>
              <h2>Renewals to keep an eye on</h2>
            </div>
            <Link href="/calendar" className="text-link">
              Calendar <ChevronRight size={15} />
            </Link>
          </div>

          <div className="list-surface">
            {soonest.slice(0, 4).map((sub) => {
              const targetDate = getNextUpcomingDate(sub);
              return (
                <Link
                  key={sub.id}
                  href={`/subscriptions/${sub.id}`}
                  className="renewal-list-row"
                >
                  <ServiceLogo
                    name={sub.name}
                    logo={sub.logo}
                    logoUrl={sub.logoUrl}
                    icon={sub.icon}
                    domain={sub.domain}
                    color={sub.color}
                    size="sm"
                  />
                  <div className="renewal-list-copy">
                    <strong>{sub.name}</strong>
                    <span>
                      {cycleLabel(sub.billingCycle, sub.customBillingDays)}
                      {sub.planName ? ` · ${sub.planName}` : ""}
                    </span>
                  </div>
                  <div className="renewal-list-meta">
                    <strong>{formatMoney(sub.price, sub.currency)}</strong>
                    <span>{formatRelativeDays(targetDate, now)}</span>
                  </div>
                  <ChevronRight size={16} className="muted-icon" />
                </Link>
              );
            })}
          </div>
        </motion.section>
      );
    }

    return null;
  };

  return (
    <div className="home-page">
      <div className="page-head">
        <div>
          <span className="page-eyebrow">{format(now, "EEEE, d MMMM")}</span>
          <h1>{greetingName ? `${greeting}, ${greetingName}` : greeting}</h1>
        </div>
        <button
          className="btn btn-outline btn-sm"
          onClick={() => setShowEditHome(true)}
        >
          <SlidersHorizontal size={15} />
          <span>Edit home</span>
        </button>
      </div>

      {/* Onboarding Empty State */}
      {!loadingSubscriptions && subscriptions.length === 0 && (
        <motion.div
          className="welcome-card"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="welcome-icon">
            <Sparkles size={22} />
          </div>
          <div>
            <h3>Welcome to Subarray</h3>
            <p>
              Manually track every subscription, start date, renewal, and expiry — with zero bank
              connections.
            </p>
          </div>
          <div className="welcome-actions">
            {!user || user.isAnonymous ? (
              <Link href="/login" className="btn btn-primary btn-sm">
                Log in to sync
              </Link>
            ) : (
              <>
                <Link href="/subscriptions/new" className="btn btn-primary btn-sm">
                  <Plus size={16} /> Add subscription
                </Link>
                <button
                  className="btn btn-outline btn-sm"
                  onClick={handleLoadDemo}
                  disabled={loadingDemo}
                >
                  {loadingDemo ? "Loading..." : "Load sample data"}
                </button>
              </>
            )}
          </div>
        </motion.div>
      )}

      <div className="home-stack">{visibleSections.map(renderSection)}</div>

      {/* Edit Home Drawer / Modal */}
      <AnimatePresence>
        {showEditHome && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowEditHome(false)}
          >
            <motion.div
              className="sheet-modal"
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 30, opacity: 0 }}
              transition={{ type: "spring", stiffness: 400, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="sheet-head">
                <div>
                  <span className="card-eyebrow">PERSONALIZE</span>
                  <h2>Edit home layout</h2>
                </div>
                <button className="icon-btn" onClick={() => setShowEditHome(false)} aria-label="Close">
                  <X size={18} />
                </button>
              </div>
              <p className="sheet-desc">
                Reorder or hide sections. Your layout syncs automatically to your account.
              </p>

              <div className="edit-home-list">
                {dashboardPrefs.sectionOrder.map((id, index) => {
                  const isHidden = dashboardPrefs.hiddenSections.includes(id);
                  return (
                    <div
                      key={id}
                      className={`edit-home-row ${isHidden ? "is-hidden" : ""}`}
                    >
                      <span className="edit-home-label">{SECTION_LABELS[id]}</span>
                      <div className="edit-home-controls">
                        <button
                          className="icon-btn-sm"
                          onClick={() => moveSection(index, -1)}
                          disabled={index === 0}
                          aria-label={`Move ${SECTION_LABELS[id]} up`}
                        >
                          <ArrowUp size={15} />
                        </button>
                        <button
                          className="icon-btn-sm"
                          onClick={() => moveSection(index, 1)}
                          disabled={index === dashboardPrefs.sectionOrder.length - 1}
                          aria-label={`Move ${SECTION_LABELS[id]} down`}
                        >
                          <ArrowDown size={15} />
                        </button>
                        <button
                          className="icon-btn-sm"
                          onClick={() => toggleSection(id)}
                          aria-label={isHidden ? "Show section" : "Hide section"}
                        >
                          {isHidden ? <EyeOff size={15} /> : <Eye size={15} />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="sheet-footer">
                <button className="btn btn-outline" onClick={resetHomeLayout}>
                  <RotateCcw size={15} /> Restore default
                </button>
                <button className="btn btn-primary" onClick={() => setShowEditHome(false)}>
                  Done
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
