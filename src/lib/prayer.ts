import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from "adhan";
import { CITY } from "./data";
import type { DailyPrayers, PrayerName } from "./types";

export const PRAYER_ORDER: PrayerName[] = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];

export function formatPrayerTime(date: Date, locale = "en-IN") {
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
    timeZone: CITY.timezone,
  }).format(date);
}

export function formatClock24(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: CITY.timezone,
  }).formatToParts(date);
  const hour = parts.find((part) => part.type === "hour")?.value ?? "00";
  const minute = parts.find((part) => part.type === "minute")?.value ?? "00";
  return `${hour}:${minute}`;
}

export function calculateMoradabadPrayers(date = new Date(), latitude = CITY.latitude, longitude = CITY.longitude): DailyPrayers {
  const params = CalculationMethod.Karachi();
  params.madhab = Madhab.Hanafi;
  params.fajrAngle = 18;
  params.ishaAngle = 18;
  const times = new PrayerTimes(new Coordinates(latitude, longitude), date, params);
  return {
    fajr: { azaan: formatClock24(times.fajr) },
    sunrise: { azaan: formatClock24(times.sunrise) },
    dhuhr: { azaan: formatClock24(times.dhuhr) },
    asr: { azaan: formatClock24(times.asr) },
    maghrib: { azaan: formatClock24(times.maghrib) },
    isha: { azaan: formatClock24(times.isha) },
  };
}

export function getScheduleForMosque(mosqueId: string, date = dateKeyInMoradabad()) {
  return {
    mosqueId,
    date,
    timings: calculateMoradabadPrayers(dateFromKey(date)),
    source: "calculated-estimate" as const,
  };
}

export function dateKeyInMoradabad(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: CITY.timezone,
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${value("year")}-${value("month")}-${value("day")}`;
}

/** Converts an ISO date key to a stable midday instant in Moradabad. */
export function dateFromKey(dateKey: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return new Date();
  return new Date(`${dateKey}T12:00:00+05:30`);
}

export function prayerDateForClock(clock: string, from = new Date()) {
  const [hours, minutes] = clock.split(":").map(Number);
  const parts = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    timeZone: CITY.timezone,
  }).formatToParts(from);
  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value) - 1;
  const day = Number(parts.find((p) => p.type === "day")?.value);
  // Asia/Kolkata has a fixed +05:30 offset, so this UTC instant represents the intended local wall time.
  return new Date(Date.UTC(year, month, day, hours - 5, minutes - 30));
}

export interface NextPrayer { name: PrayerName; at: Date; isJamaat: boolean }
export type PrayerFocus = "next" | "azaan" | "jamaat";

export function getNextPrayer(timings: DailyPrayers, from = new Date()): NextPrayer {
  const candidates: NextPrayer[] = [];
  for (const name of PRAYER_ORDER) {
    const azaanAt = prayerDateForClock(timings[name].azaan, from);
    if (azaanAt > from) candidates.push({ name, at: azaanAt, isJamaat: false });
    const jamaat = timings[name].jamaat;
    if (jamaat) {
      const jamaatAt = prayerDateForClock(jamaat, from);
      if (jamaatAt > from) candidates.push({ name, at: jamaatAt, isJamaat: true });
    }
  }
  if (candidates.length) return candidates.sort((a, b) => a.at.getTime() - b.at.getTime())[0];
  const tomorrow = new Date(from.getTime() + 24 * 60 * 60 * 1000);
  return { name: "fajr", at: prayerDateForClock(timings.fajr.azaan, tomorrow), isJamaat: false };
}

/**
 * Returns the next event for the visitor's chosen prayer focus. "next" keeps
 * the combined chronological Azaan/Jamaat behaviour; the other modes let a
 * visitor deliberately follow only Azaan or only published Jamaat times.
 */
export function getNextPrayerForMode(
  timings: DailyPrayers,
  from = new Date(),
  mode: PrayerFocus = "next",
): NextPrayer | null {
  if (mode === "next") return getNextPrayer(timings, from);
  const candidates: NextPrayer[] = [];
  for (const name of PRAYER_ORDER) {
    if (mode === "azaan") {
      const at = prayerDateForClock(timings[name].azaan, from);
      if (at > from) candidates.push({ name, at, isJamaat: false });
      continue;
    }
    const jamaat = timings[name].jamaat;
    if (!jamaat) continue;
    const at = prayerDateForClock(jamaat, from);
    if (at > from) candidates.push({ name, at, isJamaat: true });
  }
  if (candidates.length) return candidates.sort((a, b) => a.at.getTime() - b.at.getTime())[0];

  const tomorrow = new Date(from.getTime() + 24 * 60 * 60 * 1000);
  if (mode === "azaan") {
    return { name: "fajr", at: prayerDateForClock(timings.fajr.azaan, tomorrow), isJamaat: false };
  }
  if (!timings.fajr.jamaat) return null;
  return { name: "fajr", at: prayerDateForClock(timings.fajr.jamaat, tomorrow), isJamaat: true };
}

export function formatCountdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, "0")).join(":");
}

export function getHijriDate(date = new Date(), locale = "en") {
  const language = locale === "ar" ? "ar-SA" : locale === "ur" ? "ur-IN" : "en-IN";
  return new Intl.DateTimeFormat(`${language}-u-ca-islamic`, {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: CITY.timezone,
  }).format(date);
}

export function displayClock(clock?: string) {
  if (!clock || !/^([01]\d|2[0-3]):[0-5]\d$/.test(clock)) return "—";
  const [hours, minutes] = clock.split(":").map(Number);
  const suffix = hours >= 12 ? "PM" : "AM";
  const h = hours % 12 || 12;
  return `${h}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

export interface MaghribAutomationSettings {
  enabled: boolean;
  adjustJamaat: boolean;
  adjustmentMinutes: number;
}

export const DEFAULT_MAGHRIB_AUTOMATION: MaghribAutomationSettings = {
  enabled: true,
  adjustJamaat: true,
  adjustmentMinutes: 0,
};

function clockMinutes(clock: string) {
  const [hours, minutes] = clock.split(":").map(Number);
  return hours * 60 + minutes;
}

function minutesClock(total: number) {
  const wrapped = ((Math.round(total) % 1440) + 1440) % 1440;
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
}

/**
 * Keeps all manually published values stable while advancing only Maghrib for
 * the requested Moradabad date. When enabled, a published Jamaat offset (for
 * example, Azaan + 5 minutes) is preserved instead of freezing yesterday's
 * absolute Jamaat clock value.
 */
export function applyAutomaticMaghrib(
  timings: DailyPrayers,
  date: Date,
  settings: MaghribAutomationSettings = DEFAULT_MAGHRIB_AUTOMATION,
): DailyPrayers {
  if (settings.enabled === false) return timings;
  const calculated = calculateMoradabadPrayers(date);
  const baseMaghrib = timings.maghrib ?? calculated.maghrib;
  const adjustment = Math.max(-15, Math.min(15, Math.round(settings.adjustmentMinutes || 0)));
  const azaan = minutesClock(clockMinutes(calculated.maghrib.azaan) + adjustment);
  let jamaat = baseMaghrib.jamaat;
  if (jamaat && settings.adjustJamaat !== false) {
    const offset = clockMinutes(jamaat) - clockMinutes(baseMaghrib.azaan);
    if (offset >= 0 && offset <= 120) jamaat = minutesClock(clockMinutes(azaan) + offset);
  }
  return {
    ...timings,
    maghrib: {
      azaan,
      ...(jamaat ? { jamaat } : {}),
    },
  };
}
