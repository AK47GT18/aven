import { z } from "zod";

const optionalTrimmedString = z
  .string()
  .trim()
  .max(4000)
  .optional()
  .nullable()
  .transform((val) => (val === "" ? null : val ?? null));

const httpUrlString = z
  .string()
  .trim()
  .url("Must be a valid URL")
  .refine(
    (val) => /^https?:\/\//i.test(val),
    "URL must start with http:// or https://"
  );

const optionalUrl = z
  .union([
    httpUrlString,
    z.string().trim().startsWith("/", "Relative path must start with /"),
    z.literal(""),
  ])
  .optional()
  .nullable()
  .transform((val) => (!val ? null : val));

const optionalDate = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val, ctx) => {
    if (!val) return null;
    const parsed = new Date(val);
    if (Number.isNaN(parsed.getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Invalid date format",
      });
      return z.NEVER;
    }
    return parsed;
  });

export const jobInputSchema = z.object({
  title: z.string().trim().min(2).max(200),
  company: z.string().trim().min(2).max(200),
  description: z.string().trim().min(10).max(20000),
  requirements: optionalTrimmedString,
  level: optionalTrimmedString,
  field: optionalTrimmedString,
  district: optionalTrimmedString,
  experienceYears: z.coerce.number().int().min(0).max(50).optional().nullable(),
  salary: optionalTrimmedString,
  employmentType: optionalTrimmedString,
  deadline: optionalDate,
  applyUrl: optionalUrl,
  sourceUrl: optionalUrl,
  status: z.enum(["pending", "approved", "hidden"]).default("approved"),
});

export const scholarshipInputSchema = z.object({
  title: z.string().trim().min(2).max(250),
  levels: z.array(z.string().trim().min(1).max(60)).min(1),
  provider: optionalTrimmedString,
  country: optionalTrimmedString,
  summary: optionalTrimmedString,
  eligibility: optionalTrimmedString,
  funding: optionalTrimmedString,
  documents: optionalTrimmedString,
  howToApply: optionalTrimmedString,
  deadline: optionalDate,
  deadlineText: optionalTrimmedString,
  statusNote: optionalTrimmedString,
  officialLink: optionalUrl,
  sourceUrl: optionalUrl,
  lastVerified: optionalDate,
  status: z.enum(["pending", "approved", "hidden"]).default("approved"),
});

export const sourceInputSchema = z.object({
  name: z.string().trim().min(2).max(160),
  url: httpUrlString,
  type: z.string().trim().min(2).max(80),
  notes: optionalTrimmedString,
  isApproved: z.boolean().optional(),
  enabled: z.boolean().optional(),
  respectRobotsTxt: z.boolean().optional(),
});

export const profileInputSchema = z.object({
  level: z.string().trim().max(80).optional().nullable(),
  field: z.string().trim().max(150).optional().nullable(),
  district: z.string().trim().max(100).optional().nullable(),
  experienceYears: z.coerce.number().int().min(0).max(50).default(0),
  programme: z.string().trim().max(200).optional().nullable(),
  extraQualifications: z
    .array(
      z.object({
        level: z.string().trim().min(1).max(80),
        programme: z.string().trim().max(200).optional().nullable(),
        field: z.string().trim().max(150).optional().nullable(),
      })
    )
    .max(10)
    .optional(),
  licence: z.string().trim().max(100).optional().nullable(),
  licenceLevel: z.string().trim().max(80).optional().nullable(),
  skills: z.array(z.string().trim().min(1).max(60)).max(25).optional(),
  notificationsEnabled: z.boolean().default(true),
});

export const savedItemCreateSchema = z
  .object({
    itemType: z.enum(["job", "scholarship"]),
    jobId: z.string().trim().min(1).optional(),
    scholarshipId: z.string().trim().min(1).optional(),
    trackerStatus: z.enum(["saved", "applied", "interview"]).default("saved"),
    notes: optionalTrimmedString,
  })
  .refine(
    (data) =>
      (data.itemType === "job" && Boolean(data.jobId)) ||
      (data.itemType === "scholarship" && Boolean(data.scholarshipId)),
    { message: "jobId or scholarshipId is required for the selected itemType" }
  );

export const savedItemPatchSchema = z.object({
  trackerStatus: z.enum(["saved", "applied", "interview"]).optional(),
  notes: optionalTrimmedString,
});

export const reportCreateSchema = z
  .object({
    itemType: z.enum(["job", "scholarship"]),
    jobId: z.string().trim().min(1).optional(),
    scholarshipId: z.string().trim().min(1).optional(),
    reason: z.string().trim().min(3).max(120),
    details: optionalTrimmedString,
  })
  .refine(
    (data) =>
      (data.itemType === "job" && Boolean(data.jobId)) ||
      (data.itemType === "scholarship" && Boolean(data.scholarshipId)),
    { message: "jobId or scholarshipId is required for the selected itemType" }
  );

export const contentInputSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9-]+$/, "Slug must use lowercase letters, numbers, and hyphens"),
  type: z.enum([
    "cv_template",
    "cover_letter_template",
    "guide",
    "checklist",
    "scam_alert",
  ]),
  title: z.string().trim().min(2).max(200),
  summary: z.string().trim().min(5).max(500),
  body: z.string().trim().min(10).max(50000),
  tags: z.array(z.string().trim().min(1).max(60)).default([]),
  level: z.string().trim().max(80).optional().nullable(),
  field: z.string().trim().max(150).optional().nullable(),
  fileUrl: optionalUrl,
  fileFormat: z.enum(["pdf", "docx"]).optional().nullable(),
  isPublished: z.boolean().default(true),
});

export const pushTokenSchema = z.object({
  token: z.string().trim().min(10).max(300),
  platform: z.enum(["ios", "android"]),
  deviceId: z.string().trim().max(150).optional().nullable(),
});
