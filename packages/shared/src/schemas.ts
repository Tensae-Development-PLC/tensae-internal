import { z } from "zod";

export const TASK_STATUSES = ["TODO", "IN_PROGRESS", "IN_REVIEW", "DONE"] as const;
export const TASK_PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;
export const TRANSACTION_TYPES = ["IN", "OUT"] as const;
export const TRANSACTION_CHANNELS = ["BANK", "MOBILE_MONEY"] as const;
export const SYNC_STATUSES = ["RECEIVED", "ENRICHED"] as const;
export const DOCUMENT_KINDS = [
  "VAT_RECEIPT",
  "INVOICE",
  "BANK_SLIP",
  "CONTRACT",
  "SCAN",
  "OTHER",
] as const;
export const DOCUMENT_STATUSES = ["PENDING", "CHANGES_REQUESTED", "APPROVED"] as const;
export const NOTIFICATION_TYPES = [
  "TASK_ASSIGNED",
  "DEADLINE_REMINDER",
  "DOCUMENT_REVIEW",
  "DOCUMENT_STATUS",
  "MEETING_ACTION",
] as const;

function canonicalAmount(value: string | number): string | null {
  const raw = typeof value === "number" ? value.toFixed(2) : value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(raw)) return null;
  const [wholeRaw, fracRaw = ""] = raw.split(".");
  if (!wholeRaw) return null;
  const whole = wholeRaw.replace(/^0+(?=\d)/, "");
  const normalized = `${whole}.${(fracRaw + "00").slice(0, 2)}`;
  if (normalized === "0.00") return null;
  return normalized;
}

export const CATEGORIES = [
  "Client revenue",
  "Payroll",
  "Tax",
  "Software",
  "Travel",
  "Operations",
  "Professional services",
  "Transfer",
  "Other",
] as const;

export const taskStatusSchema = z.enum(TASK_STATUSES);
export const taskPrioritySchema = z.enum(TASK_PRIORITIES);
export const transactionTypeSchema = z.enum(TRANSACTION_TYPES);
export const transactionChannelSchema = z.enum(TRANSACTION_CHANNELS);
export const syncStatusSchema = z.enum(SYNC_STATUSES);
export const documentKindSchema = z.enum(DOCUMENT_KINDS);
export const documentStatusSchema = z.enum(DOCUMENT_STATUSES);
export const notificationTypeSchema = z.enum(NOTIFICATION_TYPES);

export type TaskStatus = z.infer<typeof taskStatusSchema>;
export type TaskPriority = z.infer<typeof taskPrioritySchema>;
export type TransactionType = z.infer<typeof transactionTypeSchema>;
export type TransactionChannel = z.infer<typeof transactionChannelSchema>;
export type SyncStatus = z.infer<typeof syncStatusSchema>;
export type DocumentKind = z.infer<typeof documentKindSchema>;
export type DocumentStatus = z.infer<typeof documentStatusSchema>;
export type NotificationType = z.infer<typeof notificationTypeSchema>;

/** Accepts https Google Maps links, including maps.app.goo.gl short links. */
export function isGoogleMapsUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  if (host === "maps.app.goo.gl") return url.pathname.length > 1;
  if (host === "goo.gl") return /^\/maps\/[^/]+/.test(url.pathname);
  if (host.startsWith("maps.google.")) return true;
  if (host.startsWith("google.") && (url.pathname === "/maps" || url.pathname.startsWith("/maps/"))) {
    return true;
  }
  return false;
}

const locationFields = {
  locationLat: z.number().min(-90).max(90).nullable().optional(),
  locationLng: z.number().min(-180).max(180).nullable().optional(),
  locationLabel: z.string().trim().min(1).max(200).nullable().optional(),
  mapsUrl: z.string().trim().min(1).max(2000).nullable().optional(),
};

function refineLocation(
  value: {
    locationLat?: number | null;
    locationLng?: number | null;
    mapsUrl?: string | null;
  },
  ctx: z.RefinementCtx,
): void {
  const hasLat = value.locationLat != null;
  const hasLng = value.locationLng != null;
  const hasUrl = value.mapsUrl != null && value.mapsUrl.length > 0;
  if (hasLat !== hasLng) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Latitude and longitude must be set together",
      path: ["locationLat"],
    });
  }
  if ((hasLat || hasLng) && hasUrl) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Use either map coordinates or a Google Maps link",
      path: ["mapsUrl"],
    });
  }
  if (hasUrl && value.mapsUrl && !isGoogleMapsUrl(value.mapsUrl)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Paste an https Google Maps link",
      path: ["mapsUrl"],
    });
  }
}

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1).max(200),
});

export const transactionSyncSchema = z.object({
  externalId: z.string().trim().min(1).max(128),
  amount: z.union([z.number(), z.string()]).transform((value, ctx) => {
    const normalized = canonicalAmount(value);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Amount must be a positive number with up to 2 decimal places",
      });
      return z.NEVER;
    }
    return normalized;
  }),
  currency: z
    .string()
    .trim()
    .length(3)
    .transform((value) => value.toUpperCase())
    .refine((value) => /^[A-Z]{3}$/.test(value), "Currency must be a 3-letter ISO code"),
  type: transactionTypeSchema,
  channel: transactionChannelSchema,
  occurredAt: z.string().datetime(),
  counterparty: z.string().trim().min(1).max(200),
  counterpartyAccount: z.string().trim().min(1).max(120).optional(),
  reference: z.string().trim().min(1).max(120).optional(),
});

export const transactionEnrichSchema = z
  .object({
    category: z.string().trim().min(1).max(80).nullable().optional(),
    notes: z.string().trim().max(4000).nullable().optional(),
  })
  .refine((value) => value.category !== undefined || value.notes !== undefined, {
    message: "Provide a category or notes to enrich this transaction",
  });

export const taskWriteSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(8000).optional().default(""),
    status: taskStatusSchema.optional().default("TODO"),
    priority: taskPrioritySchema.optional().default("MEDIUM"),
    deadline: z.string().datetime().nullable().optional(),
    assigneeId: z.string().uuid().nullable().optional(),
    documentIds: z.array(z.string().uuid()).max(50).optional(),
    transactionIds: z.array(z.string().uuid()).max(50).optional(),
    ...locationFields,
  })
  .superRefine(refineLocation);

export const taskPatchSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().trim().max(8000).optional(),
    status: taskStatusSchema.optional(),
    priority: taskPrioritySchema.optional(),
    deadline: z.string().datetime().nullable().optional(),
    assigneeId: z.string().uuid().nullable().optional(),
    documentIds: z.array(z.string().uuid()).max(50).optional(),
    transactionIds: z.array(z.string().uuid()).max(50).optional(),
    ...locationFields,
  })
  .superRefine(refineLocation);

export const documentWriteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  kind: documentKindSchema,
  reviewerId: z.string().uuid().nullable().optional(),
  transactionId: z.string().uuid().nullable().optional(),
});

export const documentPatchSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  kind: documentKindSchema.optional(),
  status: documentStatusSchema.optional(),
  reviewerId: z.string().uuid().nullable().optional(),
});

export const commentSchema = z.object({
  body: z.string().trim().min(1).max(4000),
});

export const meetingPointInputSchema = z.object({
  id: z.string().uuid().optional(),
  body: z.string().trim().min(1).max(4000),
});

export const meetingWriteSchema = z.object({
  title: z.string().trim().min(1).max(200),
  heldAt: z.string().datetime(),
  summary: z.string().trim().max(20000).optional().default(""),
  points: z.array(meetingPointInputSchema).max(100).optional().default([]),
});

export const meetingPatchSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  heldAt: z.string().datetime().optional(),
  summary: z.string().trim().max(20000).optional(),
  points: z.array(meetingPointInputSchema).max(100).optional(),
});

export const milestoneSchema = z.object({
  title: z.string().trim().min(1).max(200),
  occursAt: z.string().datetime(),
  description: z.string().trim().max(2000).optional().default(""),
});

export type TransactionSyncInput = z.infer<typeof transactionSyncSchema>;
export type TransactionEnrichInput = z.infer<typeof transactionEnrichSchema>;
export type TaskWriteInput = z.infer<typeof taskWriteSchema>;
export type TaskPatchInput = z.infer<typeof taskPatchSchema>;
export type DocumentWriteInput = z.infer<typeof documentWriteSchema>;
export type DocumentPatchInput = z.infer<typeof documentPatchSchema>;
export type MeetingWriteInput = z.infer<typeof meetingWriteSchema>;
export type MeetingPatchInput = z.infer<typeof meetingPatchSchema>;
export type MeetingPointInput = z.infer<typeof meetingPointInputSchema>;
export type MilestoneInput = z.infer<typeof milestoneSchema>;
