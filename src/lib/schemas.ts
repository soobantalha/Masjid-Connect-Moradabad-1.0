import { z } from "zod";

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const optionalClock = clock.optional();
const timestamp = z.union([z.string(), z.date()]).optional();

export const prayerTimeSchema = z.object({
  azaan: clock,
  jamaat: optionalClock,
});

export const dailyPrayersSchema = z.object({
  fajr: prayerTimeSchema,
  sunrise: prayerTimeSchema,
  dhuhr: prayerTimeSchema,
  asr: prayerTimeSchema,
  maghrib: prayerTimeSchema,
  isha: prayerTimeSchema,
});

export const mosqueSchema = z.object({
  id: z.string().min(1).max(160),
  name: z.string().min(1).max(180),
  address: z.string().min(1).max(500),
  locality: z.string().min(1).max(160),
  city: z.string().min(1).max(120),
  state: z.string().min(1).max(120),
  postalCode: z.string().max(20).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  googleMapsUrl: z.string().url().refine((url) => url.startsWith("https://")).optional(),
  phone: z.string().max(30).optional(),
  verified: z.boolean(),
  active: z.boolean(),
  zimmedarId: z.string().optional(),
  updatedAt: timestamp,
  facilities: z.array(z.string().max(80)).max(30).optional(),
}).passthrough();

export const prayerScheduleSchema = z.object({
  mosqueId: z.string().min(1).max(160),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  timings: dailyPrayersSchema,
  source: z.enum(["mosque-verified", "calculated-estimate"]),
  updatedBy: z.string().optional(),
  updatedAt: timestamp,
}).passthrough();

export const mosqueEventSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1).max(240),
  description: z.string().max(5000),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: clock,
  endTime: optionalClock,
  venue: z.string().min(1).max(400),
  mosqueId: z.string().min(1),
  status: z.enum(["draft", "published", "archived"]),
}).passthrough();

export const globalEventSchema = mosqueEventSchema.omit({ mosqueId: true }).extend({
  city: z.string().min(1).max(120),
}).passthrough();

export const announcementSchema = z.object({
  id: z.string().min(1),
  mosqueId: z.string().optional(),
  title: z.string().min(1).max(240),
  body: z.string().min(1).max(10_000),
  priority: z.enum(["normal", "important", "emergency"]),
  status: z.enum(["draft", "published", "archived"]).optional(),
  publishedAt: z.string(),
  expiresAt: z.string().optional(),
}).passthrough();

export const idTokenSchema = z.string().min(20).max(16_384);
export const sessionRequestSchema = z.object({ idToken: idTokenSchema }).strict();

export type SessionRequest = z.infer<typeof sessionRequestSchema>;

export const zimmedarAdminActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("review"),
    requestId: z.string().trim().min(3).max(128),
    decision: z.enum(["approved", "rejected", "evidence-requested"]),
    reason: z.string().trim().max(1500).optional().default(""),
  }).strict(),
  z.object({
    action: z.literal("setStatus"),
    uid: z.string().trim().min(3).max(128),
    status: z.enum(["active", "suspended", "revoked", "reverification-required"]),
  }).strict(),
  z.object({
    action: z.literal("getThread"),
    requestId: z.string().trim().min(3).max(128),
  }).strict(),
  z.object({
    action: z.literal("message"),
    requestId: z.string().trim().min(3).max(128),
    message: z.string().trim().min(1).max(2000),
  }).strict(),
]);

export const zimmedarRegistrationSchema = z.object({
  idToken: idTokenSchema,
  fullName: z.string().trim().min(3).max(120),
  mobile: z.string().trim().min(10).max(20),
  mosqueName: z.string().trim().min(3).max(180),
  mosqueAddress: z.string().trim().min(10).max(500),
  locality: z.string().trim().min(2).max(160),
  position: z.string().trim().min(2).max(120),
  officialPhone: z.string().trim().max(30).optional().default(""),
}).strict();

export const reviewThreadRequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("get"),
    idToken: idTokenSchema,
  }).strict(),
  z.object({
    action: z.literal("reply"),
    idToken: idTokenSchema,
    message: z.string().trim().min(1).max(2000),
  }).strict(),
]);

export const zimmedarPrayerTimesSchema = z.object({
  timings: dailyPrayersSchema,
}).strict();
