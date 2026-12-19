"use client";

import { useRef, useState } from "react";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  Calculator,
  ChevronDown,
  ImagePlus,
  Loader2,
  Plus,
  Save,
} from "lucide-react";
import {
  subscriptionSchema,
  type SubscriptionFormValues,
} from "@/lib/validation/subscription";
import { CURRENCIES, SERVICE_CATEGORIES } from "@/data/services-catalogue";
import { advanceByCycle, safeParseDate, todayISO } from "@/lib/calculations/dates";
import { ServiceLogo } from "@/components/ui/ServiceLogo";
import { uploadSubscriptionLogo } from "@/lib/firebase/storage";
import { useApp } from "@/components/providers/AppProvider";
import { generateId } from "@/lib/utils";
import type { BillingCycle, Subscription } from "@/types/subscription";

interface SubscriptionFormProps {
  mode: "create" | "edit";
  initial?: Partial<Subscription>;
  onChangeService?: () => void;
  onSuccess: (sub: Subscription) => void;
}

const REMINDER_DAY_OPTIONS = [14, 7, 3, 2, 1];
const ACCENT_COLORS = [
  "#ffffff",
  "#1ed760",
  "#e50914",
  "#8ab4f8",
  "#00a8e1",
  "#f47521",
  "#a855f7",
  "#f59e0b",
  "#10a37f",
  "#ff3278",
];

export function SubscriptionForm({
  mode,
  initial,
  onChangeService,
  onSuccess,
}: SubscriptionFormProps) {
  const { user, profileSettings, saveSub, toast } = useApp();
  const [showMore, setShowMore] = useState(
    Boolean(
      initial?.description ||
        initial?.notes ||
        initial?.paymentMethodLabel ||
        initial?.isFreeTrial ||
        (initial?.tags && initial.tags.length > 0)
    )
  );
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [logoPendingUpload, setLogoPendingUpload] = useState(
    Boolean(initial?.logoPendingUpload)
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const subIdRef = useRef(initial?.id || generateId("sub"));
  const defaultStart = initial?.startDate || todayISO();
  const defaultCycle: BillingCycle = initial?.billingCycle || "monthly";

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<SubscriptionFormValues>({
    resolver: zodResolver(subscriptionSchema),
    defaultValues: {
      name: initial?.name || "",
      category: initial?.category || "Other",
      planName: initial?.planName || "",
      description: initial?.description || "",
      notes: initial?.notes || "",
      paymentMethodLabel: initial?.paymentMethodLabel || "",
      price: initial?.price !== undefined ? initial.price : ("" as unknown as number),
      currency: initial?.currency || profileSettings.currency || "INR",
      billingCycle: defaultCycle,
      customBillingDays: initial?.customBillingDays || 30,
      startDate: defaultStart,
      nextRenewalDate:
        initial?.nextRenewalDate ??
        (mode === "create"
          ? advanceByCycle(defaultStart, defaultCycle, initial?.customBillingDays)
          : ""),
      endDate: initial?.endDate || "",
      renewalType: initial?.renewalType || "recurring",
      isFreeTrial: Boolean(initial?.isFreeTrial),
      trialEndDate: initial?.trialEndDate || "",
      tags: initial?.tags ? initial.tags.join(", ") : "",
      reminderEnabled: initial?.reminderSettings?.enabled !== false,
      reminderDays: initial?.reminderSettings?.daysBefore || [7, 3, 1],
      onEventDate: initial?.reminderSettings?.onEventDate !== false,
      logo: initial?.logo || "",
      logoUrl: initial?.logoUrl || "",
      icon: initial?.icon || "",
      domain: initial?.domain || "",
      color: initial?.color || "#34d399",
    },
  });

  const name = watch("name");
  const category = watch("category");
  const billingCycle = watch("billingCycle");
  const customBillingDays = watch("customBillingDays");
  const renewalType = watch("renewalType");
  const startDate = watch("startDate");
  const isFreeTrial = watch("isFreeTrial");
  const reminderEnabled = watch("reminderEnabled");
  const reminderDays = watch("reminderDays");
  const onEventDate = watch("onEventDate");
  const logo = watch("logo");
  const logoUrl = watch("logoUrl");
  const icon = watch("icon");
  const domain = watch("domain");
  const color = watch("color");

  const handleAutoCalculateRenewal = () => {
    const calculated = advanceByCycle(startDate, billingCycle, customBillingDays);
    setValue("nextRenewalDate", calculated, { shouldValidate: true });
    toast("Next renewal date updated");
  };

  const handleLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast("Please choose a PNG, JPG, or WebP image", "error");
      return;
    }
    setUploadingLogo(true);
    try {
      const uid = user?.uid || "local";
      const result = await uploadSubscriptionLogo(uid, subIdRef.current, file);
      setValue("logoUrl", result.url);
      setValue("icon", "");
      setLogoPendingUpload(result.pendingUpload);
      toast(
        result.pendingUpload
          ? "Logo saved locally; will sync when online"
          : "Custom logo uploaded"
      );
    } catch {
      toast("Could not process logo image", "error");
    } finally {
      setUploadingLogo(false);
    }
  };

  const toggleReminderDay = (day: number) => {
    const current = new Set(reminderDays || []);
    if (current.has(day)) current.delete(day);
    else current.add(day);
    setValue(
      "reminderDays",
      Array.from(current).sort((a, b) => b - a)
    );
  };

  const onSubmit = async (values: SubscriptionFormValues) => {
    const now = new Date().toISOString();
    const anchorDate = safeParseDate(values.nextRenewalDate || values.startDate);
    const parsedTags = (values.tags || "")
      .split(",")
      .map((t) => t.trim())
      .filter(Boolean);

    const sub: Subscription = {
      id: subIdRef.current,
      userId: user?.uid || "",
      name: values.name.trim(),
      category: values.category,
      planName: values.planName?.trim() || undefined,
      description: values.description?.trim() || undefined,
      notes: values.notes?.trim() || undefined,
      paymentMethodLabel: values.paymentMethodLabel?.trim() || undefined,
      price: Number(values.price),
      currency: values.currency,
      billingCycle: values.billingCycle,
      customBillingDays:
        values.billingCycle === "custom" ? Number(values.customBillingDays) || 30 : undefined,
      startDate: values.startDate,
      nextRenewalDate:
        values.renewalType === "one-time"
          ? values.nextRenewalDate || undefined
          : values.nextRenewalDate || undefined,
      endDate: values.endDate || undefined,
      anchorDay: anchorDate ? anchorDate.getDate() : undefined,
      renewalType: values.renewalType,
      status: initial?.status || "active",
      isFreeTrial: values.isFreeTrial,
      trialEndDate: values.isFreeTrial && values.trialEndDate ? values.trialEndDate : undefined,
      reminderSettings: {
        enabled: values.reminderEnabled,
        daysBefore: values.reminderDays,
        onEventDate: values.onEventDate,
      },
      tags: parsedTags,
      logo: values.logo || values.name.trim().slice(0, 1).toUpperCase(),
      logoUrl: values.logoUrl || undefined,
      logoPendingUpload,
      icon: values.icon || undefined,
      domain: values.domain?.trim() || undefined,
      color: values.color || "#34d399",
      isDemo: initial?.isDemo || false,
      lastPaidDate: initial?.lastPaidDate,
      createdAt: initial?.createdAt || now,
      updatedAt: now,
    };

    try {
      await saveSub(sub);
      toast(mode === "create" ? `${sub.name} added` : `${sub.name} updated`);
      onSuccess(sub);
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Could not save subscription. Please try again.",
        "error"
      );
    }
  };

  return (
    <form className="sub-form" onSubmit={handleSubmit(onSubmit)} noValidate>
      {/* 1. Service preview & info */}
      <div className="form-group-card">
        <div className="service-preview-row">
          <ServiceLogo
            name={name || "Service"}
            logo={logo}
            logoUrl={logoUrl}
            icon={icon}
            domain={domain}
            color={color}
            size="lg"
          />
          <div className="service-preview-copy">
            <strong>{name || "Your subscription"}</strong>
            <span>{category}</span>
          </div>
          <div className="service-preview-actions">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={handleLogoFile}
            />
            <button
              type="button"
              className="btn btn-outline btn-xs"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingLogo}
            >
              {uploadingLogo ? <Loader2 size={14} className="spin" /> : <ImagePlus size={14} />}
              <span>Logo</span>
            </button>
            {onChangeService && (
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={onChangeService}
              >
                Change
              </button>
            )}
          </div>
        </div>

        <div className="color-swatches">
          {ACCENT_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={`color-swatch ${color === c ? "selected" : ""}`}
              style={{ backgroundColor: c }}
              onClick={() => setValue("color", c)}
              aria-label={`Brand color ${c}`}
            />
          ))}
        </div>

        <div className="form-grid-2">
          <label className="form-field">
            <span>Service name</span>
            <input
              {...register("name")}
              placeholder="e.g. Netflix, Notion, Gym"
              autoComplete="off"
            />
            {errors.name && <em className="field-error">{errors.name.message}</em>}
          </label>

          <label className="form-field">
            <span>Category</span>
            <select {...register("category")}>
              {SERVICE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="form-grid-2">
          <label className="form-field">
            <span>
              Plan name <small>optional</small>
            </span>
            <input {...register("planName")} placeholder="e.g. Standard, Pro, Family" />
          </label>

          <label className="form-field">
            <span>
              Website for icon <small>optional</small>
            </span>
            <input
              {...register("domain")}
              placeholder="e.g. netflix.com, notion.so"
              autoComplete="off"
            />
          </label>
        </div>
      </div>

      {/* 2. Price & Currency */}
      <div className="form-group-card">
        <span className="group-eyebrow">PRICE</span>
        <div className="form-grid-2">
          <label className="form-field">
            <span>Amount</span>
            <input
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              {...register("price")}
              placeholder="0.00"
            />
            {errors.price && <em className="field-error">{errors.price.message}</em>}
          </label>

          <label className="form-field">
            <span>Currency</span>
            <select {...register("currency")}>
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.code} — {c.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* 3. Billing cycle & Tracking */}
      <div className="form-group-card">
        <span className="group-eyebrow">SCHEDULE &amp; TRACKING</span>

        <div className="form-grid-2">
          <label className="form-field">
            <span>Billing period</span>
            <select {...register("billingCycle")}>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly (3 months)</option>
              <option value="half-yearly">Half-yearly (6 months)</option>
              <option value="yearly">Yearly</option>
              <option value="custom">Custom interval</option>
            </select>
          </label>

          <label className="form-field">
            <span>Renewal tracking</span>
            <select {...register("renewalType")}>
              <option value="recurring">Recurring (manual tracking)</option>
              <option value="one-time">One-time / fixed period</option>
            </select>
          </label>
        </div>

        {billingCycle === "custom" && (
          <label className="form-field">
            <span>Repeat every (days)</span>
            <input
              type="number"
              min="1"
              max="3650"
              {...register("customBillingDays")}
              placeholder="e.g. 45"
            />
          </label>
        )}

        <div className="form-grid-2">
          <label className="form-field">
            <span>Start date</span>
            <input type="date" {...register("startDate")} />
            {errors.startDate && <em className="field-error">{errors.startDate.message}</em>}
          </label>

          <div className="form-field">
            <div className="field-label-row">
              <span>
                Next renewal date <small>{renewalType === "one-time" ? "optional" : ""}</small>
              </span>
              {renewalType === "recurring" && (
                <button
                  type="button"
                  className="inline-calc-btn"
                  onClick={handleAutoCalculateRenewal}
                >
                  <Calculator size={12} /> Auto-fill
                </button>
              )}
            </div>
            <input type="date" {...register("nextRenewalDate")} />
          </div>
        </div>

        <label className="form-field">
          <span>
            End / expiry date <small>optional</small>
          </span>
          <input type="date" {...register("endDate")} />
        </label>

        <p className="manual-note">
          Manual tracking only — Subarray never initiates payments or enables auto-pay.
        </p>
      </div>

      {/* 4. Collapsible Additional details */}
      <div className="form-group-card">
        <button
          type="button"
          className="collapsible-trigger"
          onClick={() => setShowMore((v) => !v)}
          aria-expanded={showMore}
        >
          <div>
            <strong>Additional details</strong>
            <span>Description, tags, notes, payment label, free trial</span>
          </div>
          <ChevronDown
            size={18}
            className={`collapsible-chevron ${showMore ? "open" : ""}`}
          />
        </button>

        <AnimatePresence initial={false}>
          {showMore && (
            <motion.div
              className="collapsible-body"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22 }}
            >
              <div className="collapsible-inner">
                <label className="form-field">
                  <span>
                    Description <small>optional</small>
                  </span>
                  <input
                    {...register("description")}
                    placeholder="Short summary of what this covers"
                  />
                </label>

                <div className="form-grid-2">
                  <label className="form-field">
                    <span>
                      Tags <small>comma separated</small>
                    </span>
                    <input {...register("tags")} placeholder="Work, AI, Family" />
                  </label>

                  <label className="form-field">
                    <span>
                      Payment label <small>text only</small>
                    </span>
                    <input
                      {...register("paymentMethodLabel")}
                      placeholder="e.g. Personal card / UPI note"
                    />
                  </label>
                </div>

                <div className="switch-row">
                  <div>
                    <strong>Free trial</strong>
                    <span>Track when your free trial ends</span>
                  </div>
                  <Controller
                    control={control}
                    name="isFreeTrial"
                    render={({ field }) => (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={field.value}
                        className={`switch-pill ${field.value ? "on" : ""}`}
                        onClick={() => field.onChange(!field.value)}
                      >
                        <span />
                      </button>
                    )}
                  />
                </div>

                {isFreeTrial && (
                  <label className="form-field">
                    <span>Free trial end date</span>
                    <input type="date" {...register("trialEndDate")} />
                  </label>
                )}

                <label className="form-field">
                  <span>
                    Notes <small>optional</small>
                  </span>
                  <textarea
                    rows={3}
                    {...register("notes")}
                    placeholder="Renewal reminders, cancellation URL, or anything helpful..."
                  />
                </label>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 5. Reminders */}
      <div className="form-group-card">
        <div className="switch-row">
          <div className="switch-row-icon-label">
            <Bell size={17} />
            <div>
              <strong>Reminders</strong>
              <span>Get notified before renewal or expiry</span>
            </div>
          </div>
          <Controller
            control={control}
            name="reminderEnabled"
            render={({ field }) => (
              <button
                type="button"
                role="switch"
                aria-checked={field.value}
                className={`switch-pill ${field.value ? "on" : ""}`}
                onClick={() => field.onChange(!field.value)}
              >
                <span />
              </button>
            )}
          />
        </div>

        <AnimatePresence initial={false}>
          {reminderEnabled && (
            <motion.div
              className="reminder-chip-area"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
            >
              <div className="chip-group">
                {REMINDER_DAY_OPTIONS.map((d) => {
                  const selected = reminderDays.includes(d);
                  return (
                    <button
                      key={d}
                      type="button"
                      className={`day-chip ${selected ? "selected" : ""}`}
                      onClick={() => toggleReminderDay(d)}
                    >
                      {d}d before
                    </button>
                  );
                })}
                <button
                  type="button"
                  className={`day-chip ${onEventDate ? "selected" : ""}`}
                  onClick={() => setValue("onEventDate", !onEventDate)}
                >
                  On the day
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={isSubmitting}>
        {isSubmitting ? (
          <>
            <Loader2 size={18} className="spin" />
            <span>Saving...</span>
          </>
        ) : mode === "create" ? (
          <>
            <Plus size={18} />
            <span>Add subscription</span>
          </>
        ) : (
          <>
            <Save size={18} />
            <span>Save changes</span>
          </>
        )}
      </button>
    </form>
  );
}
