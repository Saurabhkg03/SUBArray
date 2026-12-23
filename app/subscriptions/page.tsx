"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronRight,
  Grid2X2,
  Inbox,
  List,
  MoreHorizontal,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Trash2,
  XCircle,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ServiceLogo } from "@/components/ui/ServiceLogo";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  cycleLabel,
  cycleShortLabel,
  formatMoney,
  getNextUpcomingDate,
  groupTotalsByCurrency,
} from "@/lib/calculations/billing";
import {
  formatDisplayDate,
  formatRelativeDays,
  getProgressPercent,
} from "@/lib/calculations/dates";
import type { Subscription, SubscriptionStatus } from "@/types/subscription";

export default function SubscriptionsPage() {
  const router = useRouter();
  const {
    subscriptions,
    loadingSubscriptions,
    profileSettings,
    dashboardPrefs,
    updateDashboardPrefs,
    togglePause,
    toggleCancel,
    deleteSub,
    toast,
  } = useApp();

  const [period, setPeriod] = useState<"month" | "year">("month");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<SubscriptionStatus | "all">("all");
  const [sortBy, setSortBy] = useState<"next" | "name" | "price" | "recent">("next");
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Subscription | null>(null);
  const [deleting, setDeleting] = useState(false);

  const view = dashboardPrefs.defaultView || "grid";

  const totals = useMemo(
    () => groupTotalsByCurrency(subscriptions, period),
    [subscriptions, period]
  );

  const primaryTotal =
    totals.find((t) => t.currency === profileSettings.currency) ||
    totals[0] || { currency: profileSettings.currency || "INR", total: 0 };

  const activeCount = useMemo(
    () => subscriptions.filter((s) => s.status === "active").length,
    [subscriptions]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...subscriptions]
      .filter((s) => {
        if (statusFilter !== "all" && s.status !== statusFilter) return false;
        if (!q) return true;
        return `${s.name} ${s.category} ${s.planName || ""} ${s.tags.join(" ")}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => {
        if (sortBy === "name") return a.name.localeCompare(b.name);
        if (sortBy === "price") return b.price - a.price;
        if (sortBy === "recent") return (b.createdAt || "").localeCompare(a.createdAt || "");
        const da = getNextUpcomingDate(a) || a.endDate || "9999-12-31";
        const db = getNextUpcomingDate(b) || b.endDate || "9999-12-31";
        return da.localeCompare(db);
      });
  }, [subscriptions, statusFilter, query, sortBy]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteSub(deleteTarget.id);
      toast(`${deleteTarget.name} deleted`);
      setDeleteTarget(null);
    } catch {
      toast("Failed to delete subscription", "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="subs-page" onClick={() => menuOpenId && setMenuOpenId(null)}>
      <div className="page-head">
        <div>
          <span className="page-eyebrow">
            {subscriptions.length} {subscriptions.length === 1 ? "subscription" : "subscriptions"} ·{" "}
            {activeCount} active
          </span>
          <h1 className="amount-heading">
            {formatMoney(primaryTotal.total, primaryTotal.currency)}
            <span className="amount-period">/{period === "year" ? "year" : "month"}</span>
          </h1>
          {totals.length > 1 && (
            <div className="sub-multi-totals">
              {totals
                .filter((t) => t.currency !== primaryTotal.currency)
                .map((t) => (
                  <span key={t.currency}>+ {formatMoney(t.total, t.currency)}</span>
                ))}
            </div>
          )}
        </div>

        <Link href="/subscriptions/new" className="btn btn-primary btn-sm desktop-only-btn">
          <Plus size={16} />
          <span>Add subscription</span>
        </Link>
      </div>

      {/* Toolbar: Month / Year Segmented Control + Search/Filter/Sort/View */}
      <div className="subs-toolbar">
        <div className="segmented-pill" role="tablist" aria-label="Cost viewing period">
          {(["month", "year"] as const).map((p) => (
            <button
              key={p}
              role="tab"
              aria-selected={period === p}
              className={`segmented-btn ${period === p ? "active" : ""}`}
              onClick={() => setPeriod(p)}
            >
              {period === p && (
                <motion.span
                  layoutId="subs-period-pill"
                  className="segmented-active-bg"
                  transition={{ type: "spring", stiffness: 450, damping: 35 }}
                />
              )}
              <span>{p === "month" ? "Month" : "Year"}</span>
            </button>
          ))}
        </div>

        <div className="toolbar-controls">
          <div className="search-input-wrap">
            <Search size={15} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search services, tags..."
              aria-label="Search subscriptions"
            />
          </div>

          <select
            className="select-pill"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as SubscriptionStatus | "all")}
            aria-label="Filter by status"
          >
            <option value="all">All status</option>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
            <option value="expired">Expired</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <select
            className="select-pill"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "next" | "name" | "price" | "recent")}
            aria-label="Sort subscriptions"
          >
            <option value="next">Next renewal</option>
            <option value="price">Price</option>
            <option value="name">Name</option>
            <option value="recent">Recently added</option>
          </select>

          <div className="view-toggle" role="group" aria-label="View layout">
            <button
              className={view === "grid" ? "active" : ""}
              onClick={() => updateDashboardPrefs({ defaultView: "grid" })}
              aria-label="Grid view"
            >
              <Grid2X2 size={16} />
            </button>
            <button
              className={view === "list" ? "active" : ""}
              onClick={() => updateDashboardPrefs({ defaultView: "list" })}
              aria-label="List view"
            >
              <List size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Content */}
      {loadingSubscriptions ? (
        <div className="subs-grid">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="sub-card skeleton-card" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <Inbox size={26} />
          </div>
          <h3>{subscriptions.length === 0 ? "No subscriptions yet" : "No matches found"}</h3>
          <p>
            {subscriptions.length === 0
              ? "Add your first subscription to track start dates, renewals, and reminders."
              : "Try clearing your search or choosing a different status filter."}
          </p>
          <Link href="/subscriptions/new" className="btn btn-primary">
            <Plus size={16} /> Add subscription
          </Link>
        </div>
      ) : view === "grid" ? (
        <motion.div layout className="subs-grid">
          <AnimatePresence>
            {filtered.map((sub, idx) => {
              const targetDate = getNextUpcomingDate(sub) || sub.endDate;
              const progress = getProgressPercent(
                sub.startDate,
                targetDate,
                sub.billingCycle,
                sub.customBillingDays
              );
              const menuOpen = menuOpenId === sub.id;

              return (
                <motion.article
                  key={sub.id}
                  layout
                  initial={{ opacity: 0, scale: 0.96, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.22, delay: Math.min(idx * 0.025, 0.2) }}
                  className={`sub-card ${sub.status !== "active" ? "sub-card-muted" : ""}`}
                >
                  <div className="sub-card-top">
                    <Link href={`/subscriptions/${sub.id}`} className="sub-card-logo-link">
                      <ServiceLogo
                        name={sub.name}
                        logo={sub.logo}
                        logoUrl={sub.logoUrl}
                        icon={sub.icon}
                        domain={sub.domain}
                        color={sub.color}
                        size="lg"
                      />
                    </Link>

                    <div className="sub-card-top-right">
                      <span className={`status-pill status-${sub.status}`}>{sub.status}</span>
                      <div
                        className="context-menu-wrap"
                        onClick={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                        }}
                      >
                        <button
                          className="kebab-btn"
                          onClick={() => setMenuOpenId(menuOpen ? null : sub.id)}
                          aria-label={`Actions for ${sub.name}`}
                        >
                          <MoreHorizontal size={17} />
                        </button>
                        <AnimatePresence>
                          {menuOpen && (
                            <motion.div
                              className="context-menu"
                              initial={{ opacity: 0, scale: 0.95, y: -4 }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              exit={{ opacity: 0, scale: 0.95, y: -4 }}
                              transition={{ duration: 0.14 }}
                            >
                              <button
                                onClick={() => {
                                  setMenuOpenId(null);
                                  router.push(`/subscriptions/${sub.id}/edit`);
                                }}
                              >
                                <Pencil size={14} /> Edit
                              </button>
                              <button
                                onClick={async () => {
                                  setMenuOpenId(null);
                                  await togglePause(sub);
                                  toast(sub.status === "paused" ? `${sub.name} resumed` : `${sub.name} paused`);
                                }}
                              >
                                {sub.status === "paused" ? <Play size={14} /> : <Pause size={14} />}
                                {sub.status === "paused" ? "Resume" : "Pause"}
                              </button>
                              <button
                                onClick={async () => {
                                  setMenuOpenId(null);
                                  await toggleCancel(sub);
                                  toast(sub.status === "cancelled" ? `${sub.name} restored` : `${sub.name} cancelled`);
                                }}
                              >
                                <XCircle size={14} />
                                {sub.status === "cancelled" ? "Restore" : "Cancel"}
                              </button>
                              <button
                                className="danger-item"
                                onClick={() => {
                                  setMenuOpenId(null);
                                  setDeleteTarget(sub);
                                }}
                              >
                                <Trash2 size={14} /> Delete
                              </button>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>
                  </div>

                  <Link href={`/subscriptions/${sub.id}`} className="sub-card-body">
                    <h3 className="sub-card-name">{sub.name}</h3>
                    <div className="sub-card-price">
                      {sub.isFreeTrial ? (
                        <>
                          Free <span>/ trial</span>
                        </>
                      ) : (
                        <>
                          {formatMoney(sub.price, sub.currency)}
                          <span>/{cycleShortLabel(sub.billingCycle, sub.customBillingDays)}</span>
                        </>
                      )}
                    </div>

                    <div className="sub-card-footer">
                      <span>
                        {sub.status === "active"
                          ? formatRelativeDays(targetDate)
                          : sub.endDate
                          ? `Ended ${formatDisplayDate(sub.endDate, "d MMM")}`
                          : sub.status}
                      </span>
                      {targetDate && sub.status === "active" && (
                        <span>{formatDisplayDate(targetDate, "d MMM")}</span>
                      )}
                    </div>

                    <div className="sub-progress-track">
                      <div
                        className="sub-progress-fill"
                        style={{
                          width: `${sub.status === "active" ? progress : 0}%`,
                          backgroundColor: sub.color === "#ffffff" ? "#f5f5f5" : sub.color,
                        }}
                      />
                    </div>
                  </Link>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </motion.div>
      ) : (
        <div className="list-surface subs-table">
          <div className="subs-table-head">
            <span>Service</span>
            <span>Plan</span>
            <span>Amount</span>
            <span>Billing</span>
            <span>Next renewal</span>
            <span>Status</span>
            <span />
          </div>
          {filtered.map((sub) => {
            const targetDate = getNextUpcomingDate(sub) || sub.endDate;
            return (
              <Link key={sub.id} href={`/subscriptions/${sub.id}`} className="subs-table-row">
                <div className="subs-table-service">
                  <ServiceLogo
                    name={sub.name}
                    logo={sub.logo}
                    logoUrl={sub.logoUrl}
                    icon={sub.icon}
                    domain={sub.domain}
                    color={sub.color}
                    size="sm"
                  />
                  <div>
                    <strong>{sub.name}</strong>
                    <span>{sub.category}</span>
                  </div>
                </div>
                <span className="table-cell-muted">{sub.planName || "—"}</span>
                <span className="table-cell-strong">{formatMoney(sub.price, sub.currency)}</span>
                <span className="table-cell-muted">
                  {cycleLabel(sub.billingCycle, sub.customBillingDays)}
                </span>
                <span className="table-cell-muted">
                  {targetDate ? formatDisplayDate(targetDate) : "—"}
                </span>
                <span>
                  <span className={`status-pill status-${sub.status}`}>{sub.status}</span>
                </span>
                <ChevronRight size={16} className="muted-icon" />
              </Link>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.name || "subscription"}?`}
        description="This permanently removes the subscription and cancels any pending reminders. This cannot be undone."
        confirmLabel="Delete"
        danger
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
