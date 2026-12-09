import { describe, expect, it } from "vitest";
import { calculateMoradabadPrayers, formatCountdown, getNextPrayer } from "@/lib/prayer";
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

  it("formats countdown values safely", () => {
    expect(formatCountdown(3_723_000)).toBe("01:02:03");
    expect(formatCountdown(-1)).toBe("00:00:00");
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
