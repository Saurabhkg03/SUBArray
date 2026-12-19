"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ServiceLogo } from "@/components/ui/ServiceLogo";
import {
  getPushSupportStatus,
  registerDeviceForPush,
  unregisterDevicePush,
  type PushSupportStatus,
} from "@/lib/firebase/messaging";

const DAY_CHOICES = [14, 7, 3, 2, 1];

export default function NotificationSettingsPage() {
  const {
    user,
    subscriptions,
    notificationPrefs,
    updateNotificationPrefs,
    saveSub,
    toast,
  } = useApp();

  const [pushStatus, setPushStatus] = useState<PushSupportStatus | null>(null);
  const [enablingPush, setEnablingPush] = useState(false);
  const [tokenSaved, setTokenSaved] = useState(false);

  useEffect(() => {
    getPushSupportStatus().then(setPushStatus);
  }, []);

  const handleEnableBrowserPush = async () => {
    if (!user?.uid) {
      toast("Connecting to Firebase, please try again shortly", "info");
      return;
    }
    setEnablingPush(true);
    try {
      const result = await registerDeviceForPush(user.uid);
      const updated = await getPushSupportStatus();
      setPushStatus(updated);
      if (result.ok) {
        setTokenSaved(true);
        await updateNotificationPrefs({ enabled: true });
        toast("Push notifications enabled on this device");
      } else {
        toast(result.error || "Could not enable push notifications", "error");
      }
    } finally {
      setEnablingPush(false);
    }
  };

  const handleDisableBrowserPush = async () => {
    if (user?.uid) {
      await unregisterDevicePush(user.uid);
    }
    setTokenSaved(false);
    await updateNotificationPrefs({ enabled: false });
    toast("Notifications paused on this device");
  };

  const toggleDefaultDay = async (day: number) => {
    const current = new Set(notificationPrefs.defaultDaysBefore);
    if (current.has(day)) current.delete(day);
    else current.add(day);
    const next = Array.from(current).sort((a, b) => b - a);
    await updateNotificationPrefs({ defaultDaysBefore: next });
  };

  return (
    <div className="narrow-page">
      <div className="back-head">
        <Link href="/settings" className="back-btn">
          <ArrowLeft size={18} />
          <span>Settings</span>
        </Link>
      </div>

      <div className="page-head">
        <div>
          <span className="page-eyebrow">ALERTS &amp; PUSH</span>
          <h1>Notifications</h1>
        </div>
      </div>

      {/* Browser Push Status Banner */}
      <div className="push-status-card">
        <div className="push-status-head">
          <div className="push-status-icon">
            {pushStatus?.permission === "granted" && pushStatus.vapidReady ? (
              <CheckCircle2 size={20} className="status-ok-icon" />
            ) : (
              <Bell size={20} />
            )}
          </div>
          <div className="push-status-copy">
            <strong>
              {pushStatus?.permission === "granted" && tokenSaved
                ? "Browser push is active"
                : pushStatus?.permission === "denied"
                ? "Permission blocked in browser"
                : pushStatus?.supported === false
                ? "Push not supported on this browser"
                : "Enable browser push notifications"}
            </strong>
            <p>
              {pushStatus?.reason ||
                "Subarray uses Firebase Cloud Messaging and scheduled Cloud Functions to deliver reminders even when this tab is closed."}
            </p>
          </div>
        </div>

        <div className="push-status-actions">
          {pushStatus?.permission === "granted" && tokenSaved ? (
            <button className="btn btn-outline btn-sm" onClick={handleDisableBrowserPush}>
              <BellOff size={15} /> Disable on this device
            </button>
          ) : (
            <button
              className="btn btn-primary btn-sm"
              onClick={handleEnableBrowserPush}
              disabled={enablingPush || pushStatus?.supported === false}
            >
              {enablingPush ? (
                <>
                  <Loader2 size={15} className="spin" /> Requesting...
                </>
              ) : (
                <>
                  <Bell size={15} /> Enable push reminders
                </>
              )}
            </button>
          )}
        </div>

        {pushStatus && !pushStatus.vapidReady && (
          <div className="push-warning">
            <AlertCircle size={15} />
            <span>
              Web Push VAPID key is missing or incomplete in <code>.env.local</code>. Add your
              Firebase Console &rarr; Cloud Messaging &rarr; Web Push certificate public key to{" "}
              <code>NEXT_PUBLIC_FIREBASE_VAPID_KEY</code> to generate live FCM tokens.
            </span>
          </div>
        )}

        <div className="push-footnote">
          <Info size={13} />
          <span>
            Web push requires HTTPS in production, browser permission, and a registered service
            worker. Reminders are never guaranteed if the device is offline or permission is denied.
          </span>
        </div>
      </div>

      {/* Global Reminder Preferences */}
      <section className="settings-section">
        <span className="card-eyebrow">GLOBAL PREFERENCES</span>
        <div className="settings-card">
          <button
            className="setting-row"
            onClick={() => updateNotificationPrefs({ enabled: !notificationPrefs.enabled })}
          >
            <div className="setting-copy">
              <strong>All reminders</strong>
              <span>Master switch for scheduled notifications</span>
            </div>
            <span className={`switch-pill ${notificationPrefs.enabled ? "on" : ""}`}>
              <span />
            </span>
          </button>

          <button
            className="setting-row"
            onClick={() =>
              updateNotificationPrefs({
                renewalReminders: !notificationPrefs.renewalReminders,
              })
            }
          >
            <div className="setting-copy">
              <strong>Renewal reminders</strong>
              <span>Notify before recurring subscriptions renew</span>
            </div>
            <span className={`switch-pill ${notificationPrefs.renewalReminders ? "on" : ""}`}>
              <span />
            </span>
          </button>

          <button
            className="setting-row"
            onClick={() =>
              updateNotificationPrefs({
                expiryReminders: !notificationPrefs.expiryReminders,
              })
            }
          >
            <div className="setting-copy">
              <strong>Expiry reminders</strong>
              <span>Notify before fixed end dates</span>
            </div>
            <span className={`switch-pill ${notificationPrefs.expiryReminders ? "on" : ""}`}>
              <span />
            </span>
          </button>

          <button
            className="setting-row"
            onClick={() =>
              updateNotificationPrefs({
                trialReminders: !notificationPrefs.trialReminders,
              })
            }
          >
            <div className="setting-copy">
              <strong>Free trial reminders</strong>
              <span>Alert before a free trial ends</span>
            </div>
            <span className={`switch-pill ${notificationPrefs.trialReminders ? "on" : ""}`}>
              <span />
            </span>
          </button>

          <div className="setting-row static">
            <div className="setting-icon">
              <Clock size={16} />
            </div>
            <div className="setting-copy">
              <strong>Preferred time</strong>
              <span>Timezone: {notificationPrefs.timezone}</span>
            </div>
            <input
              type="time"
              className="inline-time-input"
              value={notificationPrefs.preferredTime}
              onChange={(e) =>
                updateNotificationPrefs({ preferredTime: e.target.value })
              }
            />
          </div>
        </div>
      </section>

      {/* Default Reminder Days */}
      <section className="settings-section">
        <span className="card-eyebrow">DEFAULT SCHEDULE</span>
        <div className="settings-card padded">
          <div className="chip-group">
            {DAY_CHOICES.map((day) => {
              const selected = notificationPrefs.defaultDaysBefore.includes(day);
              return (
                <button
                  key={day}
                  className={`day-chip ${selected ? "selected" : ""}`}
                  onClick={() => toggleDefaultDay(day)}
                >
                  {day} {day === 1 ? "day" : "days"} before
                </button>
              );
            })}
            <button
              className={`day-chip ${notificationPrefs.onEventDate ? "selected" : ""}`}
              onClick={() =>
                updateNotificationPrefs({ onEventDate: !notificationPrefs.onEventDate })
              }
            >
              On event date
            </button>
          </div>
        </div>
      </section>

      {/* Per-Subscription Overrides */}
      {subscriptions.length > 0 && (
        <section className="settings-section">
          <span className="card-eyebrow">PER-SUBSCRIPTION</span>
          <div className="settings-card">
            {subscriptions.map((sub) => (
              <button
                key={sub.id}
                className="setting-row"
                onClick={async () => {
                  const nextEnabled = !sub.reminderSettings.enabled;
                  await saveSub({
                    ...sub,
                    reminderSettings: {
                      ...sub.reminderSettings,
                      enabled: nextEnabled,
                    },
                  });
                  toast(`${sub.name} reminders ${nextEnabled ? "enabled" : "muted"}`);
                }}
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
                <div className="setting-copy">
                  <strong>{sub.name}</strong>
                  <span>
                    {sub.status !== "active"
                      ? `${sub.status} — paused automatically`
                      : sub.reminderSettings.enabled
                      ? `${sub.reminderSettings.daysBefore.join(", ")}d before`
                      : "Muted"}
                  </span>
                </div>
                <span
                  className={`switch-pill ${
                    sub.reminderSettings.enabled && sub.status === "active" ? "on" : ""
                  }`}
                >
                  <span />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
