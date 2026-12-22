import { onSnapshot, setDoc, type Unsubscribe } from "firebase/firestore";
import type {
  DashboardPreferences,
  HomeSectionId,
  Subscription,
  UserProfileSettings,
} from "@/types/subscription";
import {
  dashboardSettingsDoc,
  profileSettingsDoc,
  serializeTimestamps,
} from "@/lib/firebase/firestore";
import { downloadTextFile, stripUndefined } from "@/lib/utils";

export const DEFAULT_HOME_ORDER: HomeSectionId[] = [
  "overview",
  "comingUp",
  "shortcuts",
  "upcomingList",
];

export const DEFAULT_DASHBOARD_PREFS: DashboardPreferences = {
  sectionOrder: DEFAULT_HOME_ORDER,
  hiddenSections: [],
  defaultView: "grid",
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_PROFILE_SETTINGS: UserProfileSettings = {
  displayName: "",
  currency: "INR",
  monthStartDay: 1,
  theme: "dark",
  animationsEnabled: true,
  hapticsEnabled: true,
  language: "en-IN",
  homeBackground: "subtle",
  updatedAt: new Date().toISOString(),
};

export function subscribeToProfileSettings(
  uid: string,
  onData: (settings: UserProfileSettings) => void
): Unsubscribe {
  return onSnapshot(
    profileSettingsDoc(uid),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_PROFILE_SETTINGS);
        return;
      }
      const data = serializeTimestamps<Partial<UserProfileSettings>>(snap.data());
      onData({ ...DEFAULT_PROFILE_SETTINGS, ...data });
    },
    () => onData(DEFAULT_PROFILE_SETTINGS)
  );
}

export async function saveProfileSettings(
  uid: string,
  settings: Partial<UserProfileSettings>
): Promise<void> {
  await setDoc(
    profileSettingsDoc(uid),
    stripUndefined({ ...settings, updatedAt: new Date().toISOString() }),
    { merge: true }
  );
}

export function subscribeToDashboardPreferences(
  uid: string,
  onData: (prefs: DashboardPreferences) => void
): Unsubscribe {
  return onSnapshot(
    dashboardSettingsDoc(uid),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_DASHBOARD_PREFS);
        return;
      }
      const data = serializeTimestamps<Partial<DashboardPreferences>>(snap.data());
      onData({
        ...DEFAULT_DASHBOARD_PREFS,
        ...data,
        sectionOrder:
          Array.isArray(data.sectionOrder) && data.sectionOrder.length > 0
            ? data.sectionOrder
            : DEFAULT_HOME_ORDER,
        hiddenSections: Array.isArray(data.hiddenSections) ? data.hiddenSections : [],
      });
    },
    () => onData(DEFAULT_DASHBOARD_PREFS)
  );
}

export async function saveDashboardPreferences(
  uid: string,
  prefs: Partial<DashboardPreferences>
): Promise<void> {
  await setDoc(
    dashboardSettingsDoc(uid),
    stripUndefined({ ...prefs, updatedAt: new Date().toISOString() }),
    { merge: true }
  );
}

export function exportSubscriptionsAsJSON(subs: Subscription[]) {
  const payload = {
    app: "Subarray",
    version: 2,
    exportedAt: new Date().toISOString(),
    count: subs.length,
    subscriptions: subs,
  };
  downloadTextFile(
    `subarray-backup-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(payload, null, 2),
    "application/json"
  );
}

function csvEscape(value: unknown): string {
  const raw = String(value ?? "");
  const str = typeof value === "string" && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportSubscriptionsAsCSV(subs: Subscription[]) {
  const headers = [
    "Name",
    "Plan",
    "Category",
    "Status",
    "Price",
    "Currency",
    "Billing Cycle",
    "Renewal Type",
    "Start Date",
    "Next Renewal Date",
    "End Date",
    "Tags",
    "Notes",
  ];
  const rows = subs.map((s) =>
    [
      s.name,
      s.planName || "",
      s.category,
      s.status,
      s.price,
      s.currency,
      s.billingCycle === "custom" ? `custom (${s.customBillingDays || 30}d)` : s.billingCycle,
      s.renewalType,
      s.startDate,
      s.nextRenewalDate || "",
      s.endDate || "",
      s.tags.join("; "),
      s.notes || "",
    ]
      .map(csvEscape)
      .join(",")
  );
  downloadTextFile(
    `subarray-subscriptions-${new Date().toISOString().slice(0, 10)}.csv`,
    [headers.join(","), ...rows].join("\n"),
    "text/csv;charset=utf-8;"
  );
}

export function parseBackupJSON(rawText: string): Record<string, unknown>[] {
  const parsed = JSON.parse(rawText);
  if (Array.isArray(parsed)) return parsed as Record<string, unknown>[];
  if (parsed && typeof parsed === "object" && Array.isArray((parsed as { subscriptions?: unknown }).subscriptions)) {
    return (parsed as { subscriptions: Record<string, unknown>[] }).subscriptions;
  }
  throw new Error("Backup file does not contain a valid subscriptions list.");
}
