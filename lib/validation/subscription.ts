import { z } from "zod";

export const subscriptionSchema = z.object({
  name: z.string().trim().min(1, "Service name is required").max(80, "Keep the name under 80 characters"),
  category: z.string().trim().min(1, "Category is required"),
  planName: z.string().trim().max(80).optional().or(z.literal("")),
  description: z.string().trim().max(240).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
  paymentMethodLabel: z.string().trim().max(60).optional().or(z.literal("")),

  price: z.coerce.number({ invalid_type_error: "Enter a valid amount" }).min(0, "Price cannot be negative").max(10000000),
  currency: z.string().min(3).max(4).default("INR"),

  billingCycle: z.enum(["weekly", "monthly", "quarterly", "half-yearly", "yearly", "custom"]),
  customBillingDays: z.coerce.number().int().min(1).max(3650).optional(),

  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid start date"),
  nextRenewalDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid renewal date").optional().or(z.literal("")),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid end date").optional().or(z.literal("")),

  renewalType: z.enum(["recurring", "one-time"]),
  isFreeTrial: z.boolean().default(false),
  trialEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),

  tags: z.string().optional().or(z.literal("")),

  reminderEnabled: z.boolean().default(true),
  reminderDays: z.array(z.number().int().min(1).max(60)).default([7, 3, 1]),
  onEventDate: z.boolean().default(true),

  logo: z.string().optional(),
  logoUrl: z.string().optional(),
  icon: z.string().optional(),
  domain: z.string().optional(),
  color: z.string().default("#ffffff"),
});

export type SubscriptionFormValues = z.infer<typeof subscriptionSchema>;

export const authEmailSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  displayName: z.string().trim().max(60).optional(),
});

export type AuthEmailValues = z.infer<typeof authEmailSchema>;
