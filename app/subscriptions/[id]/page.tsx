"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  History,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Trash2,
  XCircle,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ServiceLogo } from "@/components/ui/ServiceLogo";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  cycleLabel,
  formatMoney,
  getNextUpcomingDate,
} from "@/lib/calculations/billing";
import { formatDisplayDate, formatRelativeDays } from "@/lib/calculations/dates";
import { subscribeToRenewalHistory } from "@/services/renewal-service";
import type { RenewalHistory } from "@/types/subscription";

export default function SubscriptionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const {
    user,
    subscriptions,
    loadingSubscriptions,
    markRenewed,
    markPaid,
    togglePause,
    toggleCancel,
    deleteSub,
    toast,
  } = useApp();

  const [history, setHistory] = useState<RenewalHistory[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const sub = subscriptions.find((s) => s.id === id);

  useEffect(() => {
    if (!user?.uid || !id) return;
    const unsub = subscribeToRenewalHistory(user.uid, id, setHistory);
    return () => unsub();
  }, [user?.uid, id]);

  if (loadingSubscriptions) {
    return (
      <div className="narrow-page">
        <div className="detail-skeleton skeleton" />
      </div>
    );
  }

  if (!sub) {
    return (
      <div className="narrow-page empty-state">
        <h2>Subscription not found</h2>
        <p>It may have been deleted or belongs to another account.</p>
        <Link href="/subscriptions" className="btn btn-primary">
          Back to subscriptions
        </Link>
      </div>
    );
  }

  const upcomingDate = getNextUpcomingDate(sub);

  const runAction = async (key: string, fn: () => Promise<void>, successMessage: string) => {
    setBusyAction(key);
    try {
      await fn();
      toast(successMessage);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Action failed", "error");
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="narrow-page">
      <div className="back-head">
        <Link href="/subscriptions" className="back-btn">
          <ArrowLeft size={18} />
          <span>Subscriptions</span>
        </Link>
        <Link href={`/subscriptions/${sub.id}/edit`} className="btn btn-outline btn-xs">
          <Pencil size={14} /> Edit
        </Link>
      </div>

      <motion.div
        className="detail-hero-card"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <ServiceLogo
          name={sub.name}
          logo={sub.logo}
          logoUrl={sub.logoUrl}
          icon={sub.icon}
          domain={sub.domain}
          color={sub.color}
          size="xl"
        />
        <div className="detail-hero-copy">
          <div className="detail-badge-row">
            <span className={`status-pill status-${sub.status}`}>{sub.status}</span>
            {sub.isFreeTrial && (
              <span className="status-pill status-trial">Free trial</span>
            )}
          </div>
          <h1>{sub.name}</h1>
          <p>
            {sub.planName ? `${sub.planName} · ` : ""}
            {sub.category}
          </p>
        </div>
      </motion.div>

      {/* Priority Pinned Note Card */}
      {sub.notes && (
        <motion.div
          className="detail-note-card"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <span className="card-eyebrow">NOTE</span>
          <p>{sub.notes}</p>
        </motion.div>
      )}

      <div className="detail-stat-pair">
        <div className="detail-stat-box">
          <span className="card-eyebrow">PRICE</span>
          <strong>
            {sub.isFreeTrial ? "Free" : formatMoney(sub.price, sub.currency)}
          </strong>
          <small>
            {sub.isFreeTrial
              ? `${formatMoney(sub.price, sub.currency)} after trial · ${cycleLabel(
                  sub.billingCycle,
                  sub.customBillingDays
                )}`
              : cycleLabel(sub.billingCycle, sub.customBillingDays)}
          </small>
        </div>
        <div className="detail-stat-box">
          <span className="card-eyebrow">
            {sub.isFreeTrial ? "TRIAL ENDS" : sub.renewalType === "one-time" ? "EXPIRES" : "NEXT RENEWAL"}
          </span>
          <strong>{upcomingDate ? formatDisplayDate(upcomingDate) : "—"}</strong>
          <small>{sub.status === "active" ? formatRelativeDays(upcomingDate) : sub.status}</small>
        </div>
      </div>

      {/* Primary Manual Actions */}
      <div className="detail-actions-grid">
        {sub.renewalType === "recurring" && (
          <button
            className="btn btn-primary"
            disabled={busyAction !== null}
            onClick={() =>
              runAction("renew", async () => {
                await markRenewed(sub);
              }, `${sub.name} renewed to next cycle`)
            }
          >
            <RotateCcw size={16} />
            <span>Mark renewed</span>
          </button>
        )}

        <button
          className="btn btn-outline"
          disabled={busyAction !== null}
          onClick={() =>
            runAction("paid", async () => {
              await markPaid(sub);
            }, "Manual payment recorded")
          }
        >
          <Check size={16} />
          <span>Mark paid</span>
        </button>

        <button
          className="btn btn-outline"
          disabled={busyAction !== null}
          onClick={() =>
            runAction("pause", async () => {
              await togglePause(sub);
            }, sub.status === "paused" ? `${sub.name} resumed` : `${sub.name} paused`)
          }
        >
          {sub.status === "paused" ? <Play size={16} /> : <Pause size={16} />}
          <span>{sub.status === "paused" ? "Resume" : "Pause"}</span>
        </button>

        <button
          className="btn btn-outline-danger"
          disabled={busyAction !== null}
          onClick={() =>
            runAction("cancel", async () => {
              await toggleCancel(sub);
            }, sub.status === "cancelled" ? `${sub.name} restored` : `${sub.name} cancelled`)
          }
        >
          <XCircle size={16} />
          <span>{sub.status === "cancelled" ? "Restore" : "Cancel"}</span>
        </button>
      </div>

      {/* Full Metadata */}
      <div className="info-surface">
        <InfoRow label="Start date" value={formatDisplayDate(sub.startDate)} />
        {sub.nextRenewalDate && (
          <InfoRow label="Next renewal" value={formatDisplayDate(sub.nextRenewalDate)} />
        )}
        {sub.endDate && <InfoRow label="End / expiry date" value={formatDisplayDate(sub.endDate)} />}
        {sub.isFreeTrial && sub.trialEndDate && (
          <InfoRow label="Free trial ends" value={formatDisplayDate(sub.trialEndDate)} />
        )}
        <InfoRow
          label="Tracking mode"
          value={sub.renewalType === "one-time" ? "One-time (fixed validity)" : "Recurring (manual)"}
        />
        <InfoRow
          label="Reminders"
          value={
            sub.reminderSettings.enabled
              ? `${sub.reminderSettings.daysBefore.join(", ")}d before${
                  sub.reminderSettings.onEventDate ? " + on day" : ""
                }`
              : "Off"
          }
        />
        {sub.paymentMethodLabel && (
          <InfoRow label="Payment label" value={sub.paymentMethodLabel} />
        )}
        {sub.lastPaidDate && (
          <InfoRow
            label="Last marked paid"
            value={formatDisplayDate(sub.lastPaidDate.slice(0, 10))}
          />
        )}
        {sub.description && <InfoRow label="Description" value={sub.description} />}
        {sub.tags.length > 0 && <InfoRow label="Tags" value={sub.tags.join(", ")} />}
      </div>

      {/* Recorded Renewal & Payment History */}
      <section className="history-section">
        <div className="section-header-row">
          <div className="history-heading">
            <History size={16} />
            <h2>Renewal history</h2>
          </div>
          <Link href="/calendar" className="text-link">
            <CalendarDays size={14} /> Calendar
          </Link>
        </div>

        {history.length === 0 ? (
          <div className="history-empty">
            No renewals or payments manually confirmed yet.
          </div>
        ) : (
          <div className="info-surface">
            {history.map((item) => (
              <div key={item.id} className="history-row">
                <div>
                  <strong>
                    {item.eventKind === "payment" ? "Marked paid" : "Renewed"}
                  </strong>
                  <span>{formatDisplayDate(item.renewalDate)}</span>
                </div>
                <div className="history-row-right">
                  <strong>{formatMoney(item.amount, item.currency)}</strong>
                  <span className={`status-pill status-${item.paymentStatus === "paid" ? "active" : "paused"}`}>
                    {item.paymentStatus}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="danger-zone">
        <button
          className="btn-delete-link"
          onClick={() => setConfirmDelete(true)}
        >
          <Trash2 size={15} />
          <span>Delete subscription permanently</span>
        </button>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={`Delete ${sub.name}?`}
        description="This will remove the subscription and cancel any pending reminders. Your history remains preserved unless deleted separately."
        confirmLabel="Delete"
        danger
        loading={busyAction === "delete"}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() =>
          runAction("delete", async () => {
            await deleteSub(sub.id);
            router.push("/subscriptions");
          }, `${sub.name} deleted`)
        }
      />
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="info-row">
      <span className="info-label">{label}</span>
      <span className="info-value">{value}</span>
    </div>
  );
}
