import { describe, expect, it } from "vitest";
import { applyAutomaticMaghrib, calculateMoradabadPrayers, dateFromKey, formatCountdown, getNextCityNamaz, getNextPrayer, getNextPrayerForMode, scheduleTimingIssues, selectBestSchedule } from "@/lib/prayer";
import { mapsUrl } from "@/lib/data";
import type { DailyPrayers } from "@/lib/types";

const schedule: DailyPrayers = {
  fajr: { azaan: "05:32", jamaat: "06:00" },
  sunrise: { azaan: "06:56" },
  dhuhr: { azaan: "12:08", jamaat: "13:30" },
  asr: { azaan: "15:41", jamaat: "16:00" },
  maghrib: { azaan: "17:18", jamaat: "17:25" },
  isha: { azaan: "18:42", jamaat: "20:00" },
};

describe("Moradabad prayer engine", () => {
  it("uses the Karachi method with Hanafi Asr", () => {
    const times = calculateMoradabadPrayers(new Date(2026, 11, 9, 12));
    expect(times.fajr.azaan).toBe("05:32");
    expect(times.sunrise.azaan).toBe("06:56");
    expect(times.dhuhr.azaan).toBe("12:08");
    expect(times.asr.azaan).toBe("15:41");
    expect(times.maghrib.azaan).toBe("17:18");
    expect(times.isha.azaan).toBe("18:42");
  });

  it("selects the next Jamaat rather than skipping congregation times", () => {
    const next = getNextPrayer(schedule, new Date("2026-12-09T05:45:00+05:30"));
    expect(next.name).toBe("fajr");
    expect(next.isJamaat).toBe(true);
  });

  it("uses the next obligatory Namaz start for the city Next Event, never Sunrise", () => {
    const from = new Date("2026-12-09T06:00:00+05:30");
    const next = getNextCityNamaz(schedule, from);
    expect(next).toMatchObject({ name: "dhuhr", isJamaat: false });
    expect(next.at.toISOString()).toBe(new Date("2026-12-09T12:08:00+05:30").toISOString());
    const afterIsha = new Date("2026-12-09T23:30:00+05:30");
    const tomorrowFajr = getNextCityNamaz(schedule, afterIsha);
    expect(tomorrowFajr.name).toBe("fajr");
    expect(tomorrowFajr.at.getTime()).toBeGreaterThan(afterIsha.getTime());
    expect(tomorrowFajr.at.toISOString()).toBe(new Date("2026-12-10T05:33:00+05:30").toISOString());
  });

  it("can focus on the next Azaan or next published Jamaat", () => {
    const from = new Date("2026-12-09T12:30:00+05:30");
    const azaan = getNextPrayerForMode(schedule, from, "azaan");
    const jamaat = getNextPrayerForMode(schedule, from, "jamaat");
    expect(azaan).toMatchObject({ name: "asr", isJamaat: false });
    expect(jamaat).toMatchObject({ name: "dhuhr", isJamaat: true });
  });

  it("rolls a focused countdown to tomorrow and handles no Jamaat", () => {
    const late = new Date("2026-12-09T23:30:00+05:30");
    const noJamaat: DailyPrayers = {
      fajr: { azaan: "05:30" },
      sunrise: { azaan: "06:55" },
      dhuhr: { azaan: "12:10" },
      asr: { azaan: "15:40" },
      maghrib: { azaan: "17:20" },
      isha: { azaan: "18:50" },
    };
    expect(getNextPrayerForMode(schedule, late, "azaan")).toMatchObject({ name: "fajr", isJamaat: false });
    expect(getNextPrayerForMode(schedule, late, "jamaat")).toMatchObject({ name: "fajr", isJamaat: true });
    expect(getNextPrayerForMode(noJamaat, late, "jamaat")).toBeNull();
  });

  it("formats countdown values safely", () => {
    expect(formatCountdown(3_723_000)).toBe("01:02:03");
    expect(formatCountdown(-1)).toBe("00:00:00");
  });
});

describe("best available mosque schedule", () => {
  const baseChoice = {
    mosque: { id: "m1", name: "A Valid Masjid" },
    schedule: { mosqueId: "m1", date: "2026-12-09", timings: schedule, source: "mosque-verified" as const, updatedAt: "2026-12-09T05:00:00.000Z" },
  };

  it("rejects an impossible verified Jamaat such as Fajr at 10:20", () => {
    const brokenTimings = { ...schedule, fajr: { azaan: "05:33", jamaat: "10:20" } };
    expect(scheduleTimingIssues(brokenTimings)).toBeGreaterThan(0);
    const broken = {
      mosque: { id: "broken", name: "A Broken Masjid" },
      schedule: { mosqueId: "broken", date: "2026-12-09", timings: brokenTimings, source: "mosque-verified" as const, updatedAt: "2026-12-09T06:00:00.000Z" },
    };
    expect(selectBestSchedule([broken, baseChoice], new Date("2026-12-09T07:00:00+05:30"))?.mosque.id).toBe("m1");
  });

  it("prefers a verified complete schedule over a calculated estimate", () => {
    const estimate = {
      mosque: { id: "estimate", name: "A Calculated Masjid" },
      schedule: { mosqueId: "estimate", date: "2026-12-09", timings: schedule, source: "calculated-estimate" as const },
    };
    expect(selectBestSchedule([estimate, baseChoice], new Date("2026-12-09T07:00:00+05:30"))?.mosque.id).toBe("m1");
  });
});

describe("persistent manual schedules and daily Maghrib", () => {
  it("keeps every non-Maghrib manual time unchanged across days", () => {
    const first = applyAutomaticMaghrib(schedule, dateFromKey("2026-12-09"), { enabled: true, adjustJamaat: true, adjustmentMinutes: 0 });
    const later = applyAutomaticMaghrib(schedule, dateFromKey("2026-12-20"), { enabled: true, adjustJamaat: true, adjustmentMinutes: 0 });
    for (const name of ["fajr", "sunrise", "dhuhr", "asr", "isha"] as const) {
      expect(first[name]).toEqual(schedule[name]);
      expect(later[name]).toEqual(schedule[name]);
    }
    expect(later.maghrib.azaan).not.toBe(first.maghrib.azaan);
  });

  it("advances Maghrib daily and preserves its published Jamaat offset", () => {
    const date = dateFromKey("2026-12-20");
    const result = applyAutomaticMaghrib(schedule, date, { enabled: true, adjustJamaat: true, adjustmentMinutes: 0 });
    const calculated = calculateMoradabadPrayers(date).maghrib.azaan;
    expect(result.maghrib.azaan).toBe(calculated);
    const toMinutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
    expect(toMinutes(result.maghrib.jamaat!) - toMinutes(result.maghrib.azaan)).toBe(7);
  });

  it("allows the Super Admin to pause automation without changing stored values", () => {
    const result = applyAutomaticMaghrib(schedule, dateFromKey("2027-01-15"), { enabled: false, adjustJamaat: true, adjustmentMinutes: 0 });
    expect(result).toEqual(schedule);
  });
});

describe("navigation URLs", () => {
  it("prefers an official HTTPS Google Maps URL", () => {
    expect(mapsUrl({ name: "Test", address: "Moradabad", googleMapsUrl: "https://maps.example/test" })).toBe("https://maps.example/test");
  });
  it("falls back to coordinates", () => {
    expect(mapsUrl({ name: "Test", address: "Moradabad", latitude: 28.84, longitude: 78.78 })).toContain("destination=28.84,78.78");
  });
});
