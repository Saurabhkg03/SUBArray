export type BillingCycle =
  | "weekly"
  | "monthly"
  | "quarterly"
  | "half-yearly"
  | "yearly"
  | "custom";

export type SubscriptionStatus = "active" | "paused" | "cancelled" | "expired";

export type RenewalType = "recurring" | "one-time";

export type ThemeMode = "dark" | "light" | "system";

export type HomeSectionId = "overview" | "comingUp" | "shortcuts" | "upcomingList";

export type CurrencyCode =
  | "INR"
  | "USD"
  | "EUR"
  | "GBP"
  | "AED"
  | "SGD"
  | "JPY"
  | "CAD"
  | "AUD";

export interface ReminderSettings {
  enabled: boolean;
  daysBefore: number[];
  onEventDate: boolean;
}

export interface Subscription {
  id: string;
  userId: string;

  name: string;
  logo?: string; // Emoji, initial, or fallback symbol
  logoUrl?: string; // Uploaded custom image URL (Firebase Storage or offline data URL)
  logoPendingUpload?: boolean;
  icon?: string; // SimpleIcons slug or Iconify prefix:name
  domain?: string; // Website domain for crisp full-color app icons
  color: string;
  category: string;
  planName?: string;

  description?: string;
  notes?: string;
  paymentMethodLabel?: string; // Text-only reminder label, NEVER an integration

  price: number;
  currency: CurrencyCode | string;

  billingCycle: BillingCycle;
  customBillingDays?: number;

  startDate: string; // yyyy-MM-dd
  nextRenewalDate?: string; // yyyy-MM-dd
  endDate?: string; // yyyy-MM-dd
  anchorDay?: number; // preserves month-end day (e.g. 31)

  renewalType: RenewalType;
  status: SubscriptionStatus;

  isFreeTrial: boolean;
  trialEndDate?: string; // yyyy-MM-dd

  reminderSettings: ReminderSettings;

  tags: string[];
  isDemo?: boolean;
  lastPaidDate?: string; // ISO string

  createdAt: string; // ISO string
  updatedAt: string; // ISO string
}

export interface RenewalHistory {
  id: string;
  userId: string;
  subscriptionId: string;
  subscriptionName: string;

  amount: number;
  currency: string;

  renewalDate: string; // yyyy-MM-dd
  paymentStatus: "paid" | "unconfirmed";
  eventKind: "renewal" | "payment";

  notes?: string;
  createdAt: string; // ISO string
}

export interface DeviceToken {
  id: string;
  userId: string;
  token: string;
  platform: "web";
  userAgent?: string;
  createdAt: string;
  updatedAt: string;
  notificationsEnabled: boolean;
}

export interface NotificationSchedule {
  id: string;
  userId: string;
  subscriptionId: string;
  subscriptionName: string;
  eventType: "renewal" | "expiry" | "trial_end";
  eventDate: string; // yyyy-MM-dd
  daysBefore: number;
  scheduledFor: string; // yyyy-MM-dd
  amount?: number;
  currency?: string;
  status: "pending" | "processing" | "sent" | "cancelled" | "failed" | "skipped";
  retryCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationPreferences {
  enabled: boolean;
  renewalReminders: boolean;
  expiryReminders: boolean;
  trialReminders: boolean;
  defaultDaysBefore: number[];
  onEventDate: boolean;
  preferredTime: string; // "09:00"
  timezone: string; // e.g. "Asia/Kolkata"
  updatedAt: string;
}

export interface DashboardPreferences {
  sectionOrder: HomeSectionId[];
  hiddenSections: HomeSectionId[];
  defaultView: "grid" | "list";
  updatedAt: string;
}

export interface UserProfileSettings {
  displayName: string;
  currency: CurrencyCode;
  monthStartDay: number; // 1-28
  theme: ThemeMode;
  animationsEnabled: boolean;
  hapticsEnabled: boolean;
  language: string;
  homeBackground: "pure" | "subtle" | "elevated";
  updatedAt: string;
}

export type CalendarEventType = "start" | "renewal" | "end" | "cancelled" | "trial_end";

export interface CalendarEvent {
  id: string;
  subscriptionId: string;
  subscriptionName: string;
  type: CalendarEventType;
  date: string; // yyyy-MM-dd
  price?: number;
  currency: string;
  isProjected: boolean;
  status: SubscriptionStatus;
  color: string;
  logo?: string;
  logoUrl?: string;
  icon?: string;
  domain?: string;
  planName?: string;
}

export interface CatalogService {
  name: string;
  category: string;
  logo: string;
  color: string;
  icon?: string;
  domain: string;
  defaultPrice?: number;
  defaultCycle?: BillingCycle;
  defaultPlan?: string;
}
