"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { MotionConfig } from "framer-motion";
import type { User } from "firebase/auth";
import type {
  DashboardPreferences,
  NotificationPreferences,
  Subscription,
  ThemeMode,
  UserProfileSettings,
} from "@/types/subscription";
import { initAppCheckIfConfigured, isFirebaseConfigured } from "@/lib/firebase/config";
import { ensureAnonymousUser, subscribeToAuth } from "@/lib/firebase/auth";
import { listenForegroundMessages } from "@/lib/firebase/messaging";
import {
  batchSaveSubscriptions,
  clearAllSubscriptions,
  deleteSubscription as deleteSubRemote,
  normalizeSubscriptionRecord,
  removeDemoSubscriptions,
  saveSubscription as saveSubRemote,
  subscribeToSubscriptions,
} from "@/services/subscription-service";
import { recordRenewalEvent } from "@/services/renewal-service";
import {
  DEFAULT_NOTIFICATION_PREFS,
  saveNotificationPreferences,
  subscribeToNotificationPreferences,
} from "@/services/notification-service";
import {
  DEFAULT_DASHBOARD_PREFS,
  DEFAULT_PROFILE_SETTINGS,
  saveDashboardPreferences,
  saveProfileSettings,
  subscribeToDashboardPreferences,
  subscribeToProfileSettings,
} from "@/services/settings-service";
import { buildDemoSubscriptions } from "@/data/services-catalogue";
import { advanceByCycle, todayISO } from "@/lib/calculations/dates";
import { ToastStack, type ToastMessage } from "@/components/ui/ToastStack";

export type SyncState = "setup" | "connecting" | "synced" | "syncing" | "offline" | "error";

interface AppContextValue {
  user: User | null;
  authReady: boolean;
  firebaseReady: boolean;
  isOnline: boolean;
  syncState: SyncState;
  hasPendingWrites: boolean;
  subscriptions: Subscription[];
  loadingSubscriptions: boolean;
  profileSettings: UserProfileSettings;
  dashboardPrefs: DashboardPreferences;
  notificationPrefs: NotificationPreferences;
  resolvedTheme: "dark" | "light";
  unreadReminderCount: number;
  toast: (message: string, kind?: "success" | "info" | "error") => void;
  saveSub: (sub: Subscription) => Promise<void>;
  deleteSub: (id: string) => Promise<void>;
  markRenewed: (sub: Subscription) => Promise<Subscription>;
  markPaid: (sub: Subscription) => Promise<Subscription>;
  togglePause: (sub: Subscription) => Promise<Subscription>;
  toggleCancel: (sub: Subscription) => Promise<Subscription>;
  loadDemoData: () => Promise<void>;
  removeDemoData: () => Promise<number>;
  clearAllData: () => Promise<void>;
  importSubscriptions: (rawList: Record<string, unknown>[]) => Promise<number>;
  updateProfileSettings: (patch: Partial<UserProfileSettings>) => Promise<void>;
  updateDashboardPrefs: (patch: Partial<DashboardPreferences>) => Promise<void>;
  updateNotificationPrefs: (patch: Partial<NotificationPreferences>) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

const THEME_STORAGE_KEY = "subarray:theme";

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [syncState, setSyncState] = useState<SyncState>(
    isFirebaseConfigured ? "connecting" : "setup"
  );
  const [hasPendingWrites, setHasPendingWrites] = useState(false);

  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [loadingSubscriptions, setLoadingSubscriptions] = useState(true);

  const [profileSettings, setProfileSettings] = useState<UserProfileSettings>(
    DEFAULT_PROFILE_SETTINGS
  );
  const [dashboardPrefs, setDashboardPrefs] = useState<DashboardPreferences>(
    DEFAULT_DASHBOARD_PREFS
  );
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFS
  );

  const [systemPrefersLight, setSystemPrefersLight] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const toast = useCallback(
    (message: string, kind: "success" | "info" | "error" = "success") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, message, kind }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    []
  );

  // Track online/offline connectivity
  useEffect(() => {
    setIsOnline(navigator.onLine);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // Register app shell service worker + optional App Check
  useEffect(() => {
    initAppCheckIfConfigured();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    const storedTheme = window.localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null;
    if (storedTheme === "dark" || storedTheme === "light" || storedTheme === "system") {
      setProfileSettings((prev) => ({ ...prev, theme: storedTheme }));
    }
  }, []);

  // Watch OS color scheme for "system" theme mode
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: light)");
    setSystemPrefersLight(media.matches);
    const handler = (e: MediaQueryListEvent) => setSystemPrefersLight(e.matches);
    media.addEventListener("change", handler);
    return () => media.removeEventListener("change", handler);
  }, []);

  const resolvedTheme: "dark" | "light" =
    profileSettings.theme === "system"
      ? systemPrefersLight
        ? "light"
        : "dark"
      : profileSettings.theme;

  // Apply theme class to document root
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("theme-light", resolvedTheme === "light");
    root.classList.toggle("theme-dark", resolvedTheme === "dark");
    root.dataset.bg = profileSettings.homeBackground;
    window.localStorage.setItem(THEME_STORAGE_KEY, profileSettings.theme);
  }, [resolvedTheme, profileSettings.homeBackground, profileSettings.theme]);

  // Foreground FCM push handler
  useEffect(() => {
    let cleanup: (() => void) | undefined;
    listenForegroundMessages((payload) => {
      const title = payload.notification?.title || "Subarray reminder";
      const body = payload.notification?.body;
      toast(body ? `${title}: ${body}` : title, "info");
    })
      .then((stop) => {
        cleanup = stop;
      })
      .catch(() => undefined);
    return () => cleanup?.();
  }, [toast]);

  // Firebase Auth initialization with automatic anonymous sign-in
  useEffect(() => {
    if (!isFirebaseConfigured) {
      setSyncState("setup");
      setAuthReady(true);
      setLoadingSubscriptions(false);
      return;
    }

    let isMounted = true;
    const unsub = subscribeToAuth(async (currentUser) => {
      if (!isMounted) return;
      if (currentUser) {
        setUser(currentUser);
        setAuthReady(true);
        return;
      }
      try {
        const anon = await ensureAnonymousUser();
        if (isMounted) {
          setUser(anon);
          setAuthReady(true);
        }
      } catch (err) {
        if (isMounted) {
          setUser(null);
          setAuthReady(true);
          setSyncState(navigator.onLine ? "error" : "offline");
          setLoadingSubscriptions(false);
          const msg = err instanceof Error ? err.message : "";
          if (msg.includes("admin-restricted-operation") || msg.includes("operation-not-allowed")) {
            toast("Enable Anonymous Sign-in in Firebase Console (Authentication → Sign-in method)", "info");
          }
        }
      }
    });

    return () => {
      isMounted = false;
      unsub();
    };
  }, [toast]);

  // Firestore real-time subscriptions keyed to the active user UID
  useEffect(() => {
    if (!authReady || !user || !isFirebaseConfigured) return;

    setLoadingSubscriptions(true);
    setSyncState(isOnline ? "syncing" : "offline");

    const unsubSubs = subscribeToSubscriptions(
      user.uid,
      (items, fromCache, pending) => {
        setSubscriptions(items);
        setHasPendingWrites(pending);
        setLoadingSubscriptions(false);
        if (!navigator.onLine) {
          setSyncState("offline");
        } else if (pending) {
          setSyncState("syncing");
        } else if (fromCache && !items.length) {
          setSyncState("syncing");
        } else {
          setSyncState("synced");
        }
      },
      () => {
        setLoadingSubscriptions(false);
        setSyncState(navigator.onLine ? "error" : "offline");
      }
    );

    const unsubProfile = subscribeToProfileSettings(user.uid, (settings) => {
      setProfileSettings(settings);
    });

    const unsubDashboard = subscribeToDashboardPreferences(user.uid, (prefs) => {
      setDashboardPrefs(prefs);
    });

    const unsubNotif = subscribeToNotificationPreferences(user.uid, (prefs) => {
      setNotificationPrefs(prefs);
    });

    return () => {
      unsubSubs();
      unsubProfile();
      unsubDashboard();
      unsubNotif();
    };
  }, [authReady, user, isOnline]);

  // Keep syncState responsive to network drops
  useEffect(() => {
    if (!isFirebaseConfigured) return;
    if (!isOnline) {
      setSyncState("offline");
    } else if (syncState === "offline" && user) {
      setSyncState(hasPendingWrites ? "syncing" : "synced");
    }
  }, [isOnline, hasPendingWrites, syncState, user]);

  const requireUid = useCallback(() => {
    if (user?.uid) return user.uid;
    throw new Error(
      "No Firebase session yet. Enable Anonymous Auth in Firebase Console or sign in via /login."
    );
  }, [user]);

  const saveSub = useCallback(
    async (sub: Subscription) => {
      const uid = requireUid();
      const normalized = { ...sub, userId: uid, updatedAt: new Date().toISOString() };
      setSubscriptions((prev) => {
        const exists = prev.some((s) => s.id === normalized.id);
        if (exists) return prev.map((s) => (s.id === normalized.id ? normalized : s));
        return [normalized, ...prev];
      });
      await saveSubRemote(uid, normalized);
    },
    [requireUid]
  );

  const deleteSub = useCallback(
    async (id: string) => {
      const uid = requireUid();
      setSubscriptions((prev) => prev.filter((s) => s.id !== id));
      await deleteSubRemote(uid, id);
    },
    [requireUid]
  );

  const markRenewed = useCallback(
    async (sub: Subscription) => {
      const uid = requireUid();
      const baseDate = sub.nextRenewalDate || todayISO();
      const nextDate =
        sub.renewalType === "one-time"
          ? sub.nextRenewalDate
          : advanceByCycle(baseDate, sub.billingCycle, sub.customBillingDays, sub.anchorDay);

      const updated: Subscription = {
        ...sub,
        nextRenewalDate: nextDate,
        status: "active",
        isFreeTrial: false,
        trialEndDate: undefined,
        updatedAt: new Date().toISOString(),
      };

      await saveSub(updated);
      await recordRenewalEvent(uid, updated, "renewal", "unconfirmed", baseDate, "Manually marked as renewed").catch(
        () => undefined
      );
      return updated;
    },
    [requireUid, saveSub]
  );

  const markPaid = useCallback(
    async (sub: Subscription) => {
      const uid = requireUid();
      const nowIso = new Date().toISOString();
      const paidDate = sub.nextRenewalDate || todayISO();

      const updated: Subscription = {
        ...sub,
        lastPaidDate: nowIso,
        updatedAt: nowIso,
      };

      await saveSub(updated);
      await recordRenewalEvent(uid, updated, "payment", "paid", paidDate, "Manually confirmed as paid").catch(
        () => undefined
      );
      return updated;
    },
    [requireUid, saveSub]
  );

  const togglePause = useCallback(
    async (sub: Subscription) => {
      const nextStatus = sub.status === "paused" ? "active" : "paused";
      const updated: Subscription = {
        ...sub,
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      };
      await saveSub(updated);
      return updated;
    },
    [saveSub]
  );

  const toggleCancel = useCallback(
    async (sub: Subscription) => {
      const nextStatus = sub.status === "cancelled" ? "active" : "cancelled";
      const updated: Subscription = {
        ...sub,
        status: nextStatus,
        endDate: nextStatus === "cancelled" ? sub.endDate || todayISO() : undefined,
        updatedAt: new Date().toISOString(),
      };
      await saveSub(updated);
      return updated;
    },
    [saveSub]
  );

  const loadDemoData = useCallback(async () => {
    const uid = requireUid();
    const demo = buildDemoSubscriptions(uid);
    await batchSaveSubscriptions(uid, demo);
  }, [requireUid]);

  const removeDemoData = useCallback(async () => {
    const uid = requireUid();
    return removeDemoSubscriptions(uid);
  }, [requireUid]);

  const clearAllData = useCallback(async () => {
    const uid = requireUid();
    await clearAllSubscriptions(uid);
    setSubscriptions([]);
  }, [requireUid]);

  const importSubscriptions = useCallback(
    async (rawList: Record<string, unknown>[]) => {
      const uid = requireUid();
      const normalized = rawList.map((item, idx) =>
        normalizeSubscriptionRecord(
          String(item.id || `imported-${Date.now()}-${idx}`),
          uid,
          item
        )
      );
      if (normalized.length > 0) {
        await batchSaveSubscriptions(uid, normalized);
      }
      return normalized.length;
    },
    [requireUid]
  );

  const updateProfileSettings = useCallback(
    async (patch: Partial<UserProfileSettings>) => {
      setProfileSettings((prev) => ({ ...prev, ...patch }));
      if (user?.uid) {
        await saveProfileSettings(user.uid, patch);
      }
    },
    [user]
  );

  const updateDashboardPrefs = useCallback(
    async (patch: Partial<DashboardPreferences>) => {
      setDashboardPrefs((prev) => ({ ...prev, ...patch }));
      if (user?.uid) {
        await saveDashboardPreferences(user.uid, patch);
      }
    },
    [user]
  );

  const updateNotificationPrefs = useCallback(
    async (patch: Partial<NotificationPreferences>) => {
      setNotificationPrefs((prev) => ({ ...prev, ...patch }));
      if (user?.uid) {
        await saveNotificationPreferences(user.uid, patch);
      }
    },
    [user]
  );

  const unreadReminderCount = useMemo(() => {
    const now = new Date();
    const limit = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7)
      .toISOString()
      .slice(0, 10);
    const today = now.toISOString().slice(0, 10);
    return subscriptions.filter(
      (s) =>
        s.status === "active" &&
        s.nextRenewalDate &&
        s.nextRenewalDate >= today &&
        s.nextRenewalDate <= limit
    ).length;
  }, [subscriptions]);

  const value = useMemo<AppContextValue>(
    () => ({
      user,
      authReady,
      firebaseReady: isFirebaseConfigured,
      isOnline,
      syncState,
      hasPendingWrites,
      subscriptions,
      loadingSubscriptions,
      profileSettings,
      dashboardPrefs,
      notificationPrefs,
      resolvedTheme,
      unreadReminderCount,
      toast,
      saveSub,
      deleteSub,
      markRenewed,
      markPaid,
      togglePause,
      toggleCancel,
      loadDemoData,
      removeDemoData,
      clearAllData,
      importSubscriptions,
      updateProfileSettings,
      updateDashboardPrefs,
      updateNotificationPrefs,
    }),
    [
      user,
      authReady,
      isOnline,
      syncState,
      hasPendingWrites,
      subscriptions,
      loadingSubscriptions,
      profileSettings,
      dashboardPrefs,
      notificationPrefs,
      resolvedTheme,
      unreadReminderCount,
      toast,
      saveSub,
      deleteSub,
      markRenewed,
      markPaid,
      togglePause,
      toggleCancel,
      loadDemoData,
      removeDemoData,
      clearAllData,
      importSubscriptions,
      updateProfileSettings,
      updateDashboardPrefs,
      updateNotificationPrefs,
    ]
  );

  return (
    <AppContext.Provider value={value}>
      <MotionConfig reducedMotion={profileSettings.animationsEnabled ? "user" : "always"}>
        {children}
        <ToastStack toasts={toasts} />
      </MotionConfig>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
