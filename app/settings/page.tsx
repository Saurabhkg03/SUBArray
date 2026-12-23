"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  CalendarDays,
  ChevronRight,
  Database,
  Download,
  FileSpreadsheet,
  Globe,
  LogOut,
  Palette,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  User,
  WalletCards,
  Zap,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { CURRENCIES } from "@/data/services-catalogue";
import { getAuthProviderLabel, signOutUser } from "@/lib/firebase/auth";
import {
  exportSubscriptionsAsCSV,
  exportSubscriptionsAsJSON,
  parseBackupJSON,
} from "@/services/settings-service";
import { getInitials } from "@/lib/utils";
import type { CurrencyCode, ThemeMode } from "@/types/subscription";

export default function SettingsPage() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const {
    user,
    subscriptions,
    profileSettings,
    notificationPrefs,
    syncState,
    updateProfileSettings,
    loadDemoData,
    removeDemoData,
    clearAllData,
    importSubscriptions,
    toast,
  } = useApp();

  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmRemoveDemo, setConfirmRemoveDemo] = useState(false);
  const [busy, setBusy] = useState(false);

  const demoCount = subscriptions.filter(
    (s) => s.isDemo || s.id.startsWith("demo-")
  ).length;

  const isLoggedIn = Boolean(user && !user.isAnonymous);
  const displayName =
    user?.displayName ||
    profileSettings.displayName ||
    (isLoggedIn
      ? user?.email?.split("@")[0] || "Subarray User"
      : user?.isAnonymous
      ? "Guest Session"
      : "Not signed in");

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const records = parseBackupJSON(text);
      const count = await importSubscriptions(records);
      toast(`${count} subscriptions imported to Firestore`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Invalid backup file", "error");
    } finally {
      e.target.value = "";
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    toast("Signed out");
    router.push("/login");
  };

  const handleClearAll = async () => {
    setBusy(true);
    try {
      await clearAllData();
      setConfirmReset(false);
      toast("All subscriptions removed");
    } catch {
      toast("Failed to clear data", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveDemo = async () => {
    setBusy(true);
    try {
      const removed = await removeDemoData();
      setConfirmRemoveDemo(false);
      toast(removed ? `Removed ${removed} demo subscriptions` : "No demo items found");
    } catch {
      toast("Failed to remove demo data", "error");
    } finally {
      setBusy(false);
    }
  };

  const handleLoadDemo = async () => {
    try {
      await loadDemoData();
      toast("Sample subscriptions loaded");
    } catch {
      toast("Could not load sample data", "error");
    }
  };

  return (
    <div className="settings-page">
      <div className="page-head">
        <div>
          <span className="page-eyebrow">PREFERENCES</span>
          <h1>Settings</h1>
        </div>
        <span className={`sync-badge sync-${syncState}`}>
          {syncState === "synced"
            ? "Synced"
            : syncState === "syncing"
            ? "Syncing..."
            : syncState === "signed_out"
            ? "Not signed in"
            : syncState === "offline"
            ? "Offline cache"
            : syncState === "setup"
            ? "Setup needed"
            : "Connecting"}
        </span>
      </div>

      <div className="settings-columns">
        {/* Column 1 */}
        <div className="settings-col">
          {/* Account */}
          <section className="settings-section">
            <span className="card-eyebrow">ACCOUNT</span>
            <div className="settings-card">
              <div className="account-header-row">
                <div className="avatar lg">
                  {isLoggedIn ? getInitials(displayName) : <User size={18} />}
                </div>
                <div className="account-header-copy">
                  <strong>{displayName}</strong>
                  <span>{isLoggedIn ? user?.email || getAuthProviderLabel(user) : "Sign in to sync your data"}</span>
                </div>
              </div>

              {!isLoggedIn ? (
                <>
                  <Link href="/login" className="setting-row">
                    <div className="setting-icon">
                      <User size={16} />
                    </div>
                    <div className="setting-copy">
                      <strong>Log in or sign up</strong>
                      <span>Sync your subscriptions across devices</span>
                    </div>
                    <ChevronRight size={16} className="muted-icon" />
                  </Link>
                  {user?.isAnonymous && (
                    <button className="setting-row" onClick={handleSignOut}>
                      <div className="setting-icon">
                        <LogOut size={16} />
                      </div>
                      <div className="setting-copy">
                        <strong>Sign out of guest session</strong>
                        <span>Return to a clean signed-out state</span>
                      </div>
                      <ChevronRight size={16} className="muted-icon" />
                    </button>
                  )}
                </>
              ) : (
                <button className="setting-row" onClick={handleSignOut}>
                  <div className="setting-icon">
                    <LogOut size={16} />
                  </div>
                  <div className="setting-copy">
                    <strong>Sign out</strong>
                    <span>{getAuthProviderLabel(user)}</span>
                  </div>
                  <ChevronRight size={16} className="muted-icon" />
                </button>
              )}
            </div>
          </section>

          {/* Money */}
          <section className="settings-section">
            <span className="card-eyebrow">MONEY</span>
            <div className="settings-card">
              <div className="setting-row static">
                <div className="setting-icon">
                  <WalletCards size={16} />
                </div>
                <div className="setting-copy">
                  <strong>Main currency</strong>
                  <span>Default display currency</span>
                </div>
                <select
                  className="inline-select"
                  value={profileSettings.currency}
                  onChange={(e) =>
                    updateProfileSettings({ currency: e.target.value as CurrencyCode })
                  }
                  aria-label="Main currency"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol})
                    </option>
                  ))}
                </select>
              </div>

              <div className="setting-row static">
                <div className="setting-icon">
                  <CalendarDays size={16} />
                </div>
                <div className="setting-copy">
                  <strong>Month starts on</strong>
                  <span>Cycle display anchor</span>
                </div>
                <select
                  className="inline-select"
                  value={profileSettings.monthStartDay}
                  onChange={(e) =>
                    updateProfileSettings({ monthStartDay: Number(e.target.value) })
                  }
                  aria-label="Month start day"
                >
                  {[1, 5, 10, 15, 20, 25].map((d) => (
                    <option key={d} value={d}>
                      Day {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* App */}
          <section className="settings-section">
            <span className="card-eyebrow">APP</span>
            <div className="settings-card">
              <Link href="/settings/notifications" className="setting-row">
                <div className="setting-icon">
                  <Bell size={16} />
                </div>
                <div className="setting-copy">
                  <strong>Notifications &amp; reminders</strong>
                  <span>
                    {notificationPrefs.enabled
                      ? `On · ${notificationPrefs.defaultDaysBefore.join(", ")}d before`
                      : "Paused"}
                  </span>
                </div>
                <ChevronRight size={16} className="muted-icon" />
              </Link>

              <div className="setting-row static">
                <div className="setting-icon">
                  <Globe size={16} />
                </div>
                <div className="setting-copy">
                  <strong>Region &amp; format</strong>
                  <span>Used for dates and currency</span>
                </div>
                <span className="setting-value-pill">{profileSettings.language}</span>
              </div>

              <div className="setting-row static">
                <div className="setting-icon">
                  <Shield size={16} />
                </div>
                <div className="setting-copy">
                  <strong>Privacy first</strong>
                  <span>Manual tracking only · zero bank connections</span>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Column 2 */}
        <div className="settings-col">
          {/* Appearance */}
          <section className="settings-section">
            <span className="card-eyebrow">APPEARANCE</span>
            <div className="settings-card">
              <div className="setting-row static">
                <div className="setting-icon">
                  <Palette size={16} />
                </div>
                <div className="setting-copy">
                  <strong>Theme</strong>
                  <span>Dark, light, or match device</span>
                </div>
                <select
                  className="inline-select"
                  value={profileSettings.theme}
                  onChange={(e) =>
                    updateProfileSettings({ theme: e.target.value as ThemeMode })
                  }
                  aria-label="Theme"
                >
                  <option value="dark">Dark</option>
                  <option value="light">Light</option>
                  <option value="system">System</option>
                </select>
              </div>

              <div className="setting-row static">
                <div className="setting-icon">
                  <Sparkles size={16} />
                </div>
                <div className="setting-copy">
                  <strong>Home background</strong>
                  <span>Surface tone depth</span>
                </div>
                <select
                  className="inline-select"
                  value={profileSettings.homeBackground}
                  onChange={(e) =>
                    updateProfileSettings({
                      homeBackground: e.target.value as "pure" | "subtle" | "elevated",
                    })
                  }
                  aria-label="Home background"
                >
                  <option value="pure">Pure black</option>
                  <option value="subtle">Subtle glow</option>
                  <option value="elevated">Soft charcoal</option>
                </select>
              </div>

              <button
                className="setting-row"
                onClick={() =>
                  updateProfileSettings({
                    animationsEnabled: !profileSettings.animationsEnabled,
                  })
                }
              >
                <div className="setting-icon">
                  <Zap size={16} />
                </div>
                <div className="setting-copy">
                  <strong>Smooth animations</strong>
                  <span>Page and tab transitions</span>
                </div>
                <span
                  className={`switch-pill ${profileSettings.animationsEnabled ? "on" : ""}`}
                >
                  <span />
                </span>
              </button>
            </div>
          </section>

          {/* Your Data */}
          <section className="settings-section">
            <span className="card-eyebrow">YOUR DATA</span>
            <div className="settings-card">
              <button
                className="setting-row"
                onClick={() => {
                  exportSubscriptionsAsJSON(subscriptions);
                  toast("JSON backup downloaded");
                }}
              >
                <div className="setting-icon">
                  <Download size={16} />
                </div>
                <div className="setting-copy">
                  <strong>Export JSON backup</strong>
                  <span>Full restore-ready archive ({subscriptions.length} items)</span>
                </div>
                <ChevronRight size={16} className="muted-icon" />
              </button>

              <button
                className="setting-row"
                onClick={() => {
                  exportSubscriptionsAsCSV(subscriptions);
                  toast("CSV spreadsheet exported");
                }}
              >
                <div className="setting-icon">
                  <FileSpreadsheet size={16} />
                </div>
                <div className="setting-copy">
                  <strong>Export CSV</strong>
                  <span>Open in Excel or Google Sheets</span>
                </div>
                <ChevronRight size={16} className="muted-icon" />
              </button>

              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                className="sr-only"
                onChange={handleImportFile}
              />
              <button className="setting-row" onClick={() => fileRef.current?.click()}>
                <div className="setting-icon">
                  <Upload size={16} />
                </div>
                <div className="setting-copy">
                  <strong>Import backup</strong>
                  <span>Restore subscriptions from a JSON file</span>
                </div>
                <ChevronRight size={16} className="muted-icon" />
              </button>

              <button className="setting-row" onClick={handleLoadDemo}>
                <div className="setting-icon">
                  <Database size={16} />
                </div>
                <div className="setting-copy">
                  <strong>Load sample subscriptions</strong>
                  <span>Preview the app with 5 realistic services</span>
                </div>
                <ChevronRight size={16} className="muted-icon" />
              </button>

              {demoCount > 0 && (
                <button
                  className="setting-row"
                  onClick={() => setConfirmRemoveDemo(true)}
                >
                  <div className="setting-icon">
                    <Sparkles size={16} />
                  </div>
                  <div className="setting-copy">
                    <strong>Remove sample data</strong>
                    <span>{demoCount} sample items currently present</span>
                  </div>
                  <ChevronRight size={16} className="muted-icon" />
                </button>
              )}

              <button
                className="setting-row danger-row"
                onClick={() => setConfirmReset(true)}
              >
                <div className="setting-icon danger">
                  <Trash2 size={16} />
                </div>
                <div className="setting-copy">
                  <strong>Reset application data</strong>
                  <span>Permanently delete all subscriptions</span>
                </div>
                <ChevronRight size={16} className="muted-icon" />
              </button>
            </div>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={confirmRemoveDemo}
        title="Remove sample subscriptions?"
        description="Only items tagged as sample data will be deleted. Your personal subscriptions remain untouched."
        confirmLabel="Remove samples"
        loading={busy}
        onCancel={() => setConfirmRemoveDemo(false)}
        onConfirm={handleRemoveDemo}
      />

      <ConfirmDialog
        open={confirmReset}
        title="Reset all subscription data?"
        description="This permanently removes every subscription stored under your account in Firestore. Consider exporting a JSON backup first."
        confirmLabel="Reset everything"
        danger
        loading={busy}
        onCancel={() => setConfirmReset(false)}
        onConfirm={handleClearAll}
      />
    </div>
  );
}
