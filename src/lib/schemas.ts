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
  // Phone numbers are private operational contact details. They are never
  // included in the public mosque read model.
  // These two contacts are explicitly marked public by the mosque and are
  // safe to show on public mosque profiles.
  publicContactName: z.string().max(120).optional(),
  publicContactPhone: z.string().max(30).optional(),
  verified: z.boolean(),
  active: z.boolean(),
  zimmedarId: z.string().optional(),
  updatedAt: timestamp,
  lastPrayerUpdateAt: timestamp,
  createdAt: timestamp,
  imamName: z.string().max(120).optional(),
  mutawalliName: z.string().max(120).optional(),
  maktabAvailable: z.boolean().optional(),
  maktabDetails: z.string().max(300).optional(),
  janazahAvailable: z.boolean().optional(),
  charpaiAvailable: z.boolean().optional(),
  charpaiCount: z.number().int().min(0).max(500).optional(),
  facilities: z.array(z.string().max(80)).max(30).optional(),
});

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

export const visitorProfileSchema = z.object({
  id: z.string().trim().regex(/^[a-zA-Z0-9-]{12,80}$/),
  name: z.string().trim().min(2).max(80),
  preferredMosqueId: z.string().trim().min(3).max(128).optional(),
  preferredMosqueName: z.string().trim().min(2).max(180).optional(),
  locale: z.enum(["en", "ur", "ar"]).default("en"),
  // Kept optional for older installed clients.
  consentToSheets: z.literal(true).optional(),
}).strict();

export const visitorActivitySchema = z.object({
  id: z.string().trim().regex(/^[a-zA-Z0-9-]{12,80}$/),
  tab: z.string().trim().min(1).max(80),
  newSession: z.boolean().optional().default(false),
  tabCounts: z.record(z.number().int().min(0).max(100000)).optional(),
  mosqueId: z.string().trim().min(3).max(128).optional(),
  mosqueName: z.string().trim().min(2).max(180).optional(),
}).strict();

export const visitorProfileDeleteSchema = z.object({
  id: z.string().trim().regex(/^[a-zA-Z0-9-]{12,80}$/),
}).strict();

export const idTokenSchema = z.string().min(20).max(16_384);
export const sessionRequestSchema = z.object({
  idToken: idTokenSchema,
  deviceId: z.string().trim().min(16).max(128).optional(),
  confirmationPassword: z.string().min(1).max(256).optional(),
  loginChallengeId: z.string().trim().regex(/^[a-f0-9]{48}$/).optional(),
  pendingChallengeId: z.string().trim().regex(/^[a-f0-9]{48}$/).optional(),
}).strict();

export const adminDeviceChallengeSchema = z.object({
  idToken: idTokenSchema,
  challenge: z.string().trim().min(32).max(128),
  deviceId: z.string().trim().min(16).max(128),
}).strict();

export const adminEmailLinkVerificationSchema = z.object({
  email: z.string().trim().email().max(254),
  oobCode: z.string().trim().min(16).max(1024),
  challenge: z.string().trim().regex(/^[a-f0-9]{48}$/),
  deviceId: z.string().trim().min(16).max(128),
}).strict();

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

const optionalRegistrationText = (max: number) => z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().max(max).optional(),
);

const optionalRegistrationUrl = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().url().max(1000).refine((url) => url.startsWith("https://"), "URL must use HTTPS.").nullable().optional(),
);

export const zimmedarRegistrationSchema = z.object({
  idToken: idTokenSchema,
  fullName: z.string().trim().min(3).max(120),
  mobile: z.string().trim().min(10).max(20),
  mosqueName: z.string().trim().min(3).max(180),
  mosqueAddress: z.string().trim().min(10).max(500),
  locality: z.string().trim().min(2).max(160),
  applicantRole: z.string().trim().min(2).max(80),
  position: z.string().trim().max(120).optional().default(""),
  imamName: optionalRegistrationText(120),
  mutawalliName: optionalRegistrationText(120),
  maktabAvailable: z.boolean().optional().default(false),
  maktabDetails: z.string().trim().max(300).optional().default(""),
  janazahAvailable: z.boolean().optional().default(false),
  charpaiAvailable: z.boolean().optional().default(false),
  charpaiCount: z.number().int().min(0).max(500).optional().default(0),
  facilities: z.array(z.string().trim().min(1).max(80)).max(30).optional().default([]),
  officialPhone: z.string().trim().max(30).optional().default(""),
  publicContactName: optionalRegistrationText(120),
  publicContactPhone: optionalRegistrationText(30),
  // Legacy fields accepted from older installed registration clients but no
  // longer displayed, stored or published. New clients send one public contact.
  ovtContactName: optionalRegistrationText(120),
  ovtContactPhone: optionalRegistrationText(30),
  googleMapsUrl: optionalRegistrationUrl,
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
}).strict().refine(
  (value) => (value.latitude == null) === (value.longitude == null),
  "Latitude and longitude must be provided together.",
);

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

const optionalUrl = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().url().max(1000).refine((url) => url.startsWith("https://"), "URL must use HTTPS.").nullable().optional(),
);

const optionalText = (max: number) => z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().trim().max(max).nullable().optional(),
);

/** Fields an approved Mosque Manager may edit on their own assigned mosque. */
export const zimmedarMosqueUpdateSchema = z.object({
  name: z.string().trim().min(3).max(180).optional(),
  address: z.string().trim().min(8).max(500).optional(),
  locality: z.string().trim().min(2).max(160).optional(),
  city: z.string().trim().min(2).max(120).optional(),
  state: z.string().trim().min(2).max(120).optional(),
  postalCode: optionalText(20),
  phone: optionalText(30),
  publicContactName: optionalText(120),
  publicContactPhone: optionalText(30),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  googleMapsUrl: optionalUrl,
  imamName: optionalText(120),
  mutawalliName: optionalText(120),
  maktabAvailable: z.boolean().nullable().optional(),
  maktabDetails: optionalText(300),
  janazahAvailable: z.boolean().nullable().optional(),
  charpaiAvailable: z.boolean().nullable().optional(),
  charpaiCount: z.number().int().min(0).max(500).nullable().optional(),
  facilities: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
}).strict()
  .refine((value) => Object.keys(value).length > 0, "At least one mosque field is required.")
  .refine(
    (value) => (value.latitude == null) === (value.longitude == null),
    "Latitude and longitude must be provided together, or both left empty.",
  );

export const zimmedarAnnouncementSchema = z.object({
  title: z.string().trim().min(3).max(180),
  body: z.string().trim().min(3).max(1000),
  priority: z.enum(["normal", "important", "emergency"]).default("normal"),
  expiresAt: z.string().trim().max(40).optional(),
}).strict();

export const zimmedarAnnouncementStatusSchema = z.object({
  id: z.string().trim().min(3).max(128),
  status: z.enum(["published", "archived"]),
}).strict();

export const zimmedarEventSchema = z.object({
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().min(3).max(2000),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: clock,
  endTime: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    clock.optional(),
  ),
  venue: z.string().trim().min(2).max(300),
}).strict();

export const zimmedarEventStatusSchema = z.object({
  id: z.string().trim().min(3).max(128),
  status: z.enum(["published", "archived"]),
}).strict();

const adminMosqueSchema = z.object({
  id: z.string().trim().min(3).max(128).regex(/^[a-z0-9-]+$/),
  name: z.string().trim().min(3).max(180),
  address: z.string().trim().min(8).max(500),
  locality: z.string().trim().min(2).max(160),
  city: z.string().trim().min(2).max(120),
  state: z.string().trim().min(2).max(120),
  postalCode: optionalText(20),
  phone: optionalText(30),
  publicContactName: optionalText(120),
  publicContactPhone: optionalText(30),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  googleMapsUrl: optionalUrl,
  verified: z.boolean().optional().default(false),
  active: z.boolean().optional().default(true),
  imamName: optionalText(120),
  mutawalliName: optionalText(120),
  maktabAvailable: z.boolean().nullable().optional(),
  maktabDetails: optionalText(300),
  janazahAvailable: z.boolean().nullable().optional(),
  charpaiAvailable: z.boolean().nullable().optional(),
  charpaiCount: z.number().int().min(0).max(500).nullable().optional(),
  facilities: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
}).strict();

const adminGlobalEventSchema = z.object({
  id: z.string().trim().min(3).max(128).regex(/^[A-Za-z0-9_-]+$/).optional(),
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().min(3).max(2500),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startTime: clock,
  endTime: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    clock.optional(),
  ),
  venue: z.string().trim().min(2).max(300),
  status: z.enum(["draft", "published", "archived"]).optional().default("published"),
}).strict();

const adminAnnouncementSchema = z.object({
  id: z.string().trim().min(3).max(128).regex(/^[A-Za-z0-9_-]+$/).optional(),
  mosqueId: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    z.string().trim().min(3).max(128).nullable().optional(),
  ),
  title: z.string().trim().min(3).max(180),
  body: z.string().trim().min(3).max(10_000),
  priority: z.enum(["normal", "important", "emergency"]).default("normal"),
  status: z.enum(["draft", "published", "archived"]).default("published"),
  expiresAt: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    z.string().trim().max(40).nullable().optional(),
  ),
}).strict();

const adminSettingsSchema = z.object({
  reminderDays: z.number().int().min(1).max(90),
  warningDays: z.number().int().min(1).max(90),
  inactiveDays: z.number().int().min(1).max(90),
  reliabilityWeights: z.object({
    verification: z.number().min(0).max(100),
    freshness: z.number().min(0).max(100),
    activity: z.number().min(0).max(100),
    completeness: z.number().min(0).max(100),
    events: z.number().min(0).max(100),
  }).strict(),
  calculationMethod: z.string().trim().min(2).max(120),
  asrMethod: z.string().trim().min(2).max(80),
  adsWeb: z.boolean().optional(),
  testAds: z.boolean().optional(),
  autoMaghrib: z.boolean().optional(),
  autoMaghribJamaat: z.boolean().optional(),
  maghribAdjustmentMinutes: z.number().int().min(-15).max(15).optional(),
}).strict().refine(
  (value) => value.reminderDays < value.warningDays && value.warningDays < value.inactiveDays,
  "Reminder, warning and inactive thresholds must be increasing.",
).refine(
  (value) => Object.values(value.reliabilityWeights).reduce((sum, item) => sum + item, 0) === 100,
  "Reliability weights must total 100.",
);

export const adminPublishActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("saveMosque"), mosque: adminMosqueSchema }).strict(),
  z.object({ action: z.literal("deleteMosque"), mosqueId: z.string().trim().min(3).max(128) }).strict(),
  z.object({
    action: z.literal("moderateMosqueEvent"),
    eventId: z.string().trim().min(3).max(128),
    status: z.enum(["published", "archived", "draft"]),
  }).strict(),
  z.object({
    action: z.literal("deleteMosqueEvent"),
    eventId: z.string().trim().min(3).max(128),
  }).strict(),
  z.object({ action: z.literal("saveGlobalEvent"), event: adminGlobalEventSchema }).strict(),
  z.object({ action: z.literal("saveAnnouncement"), announcement: adminAnnouncementSchema }).strict(),
  z.object({
    action: z.literal("setAnnouncementStatus"),
    announcementId: z.string().trim().min(3).max(128),
    status: z.enum(["draft", "published", "archived"]),
  }).strict(),
  z.object({
    action: z.literal("deleteAnnouncement"),
    announcementId: z.string().trim().min(3).max(128),
  }).strict(),
  z.object({
    action: z.literal("deleteGlobalEvent"),
    eventId: z.string().trim().min(3).max(128),
  }).strict(),
  z.object({
    action: z.literal("adminCorrectPrayerTimes"),
    mosqueId: z.string().trim().min(3).max(128),
    timings: dailyPrayersSchema,
  }).strict(),
  z.object({
    action: z.literal("restorePrayerTimes"),
    mosqueId: z.string().trim().min(3).max(128),
  }).strict(),
  z.object({ action: z.literal("updateAdminSettings"), settings: adminSettingsSchema }).strict(),
  z.object({
    action: z.literal("updateAdSettings"),
    adsWeb: z.boolean(),
    testAds: z.boolean(),
  }).strict(),
  z.object({
    action: z.literal("sendAdminNotification"),
    title: z.string().trim().min(3).max(150),
    body: z.string().trim().min(3).max(500),
    audience: z.enum(["mosque", "city"]),
    mosqueId: z.string().trim().min(3).max(128).optional(),
    priority: z.enum(["normal", "important", "emergency"]).default("normal"),
  }).strict(),
]);
