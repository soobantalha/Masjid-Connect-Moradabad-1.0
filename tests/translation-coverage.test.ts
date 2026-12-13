import { describe, expect, it } from "vitest";
import { phraseTranslations } from "@/lib/runtime-translations";

describe("Urdu and Arabic public-interface coverage", () => {
  it("ships complete reviewed phrase tables with no mojibake", () => {
    expect(Object.keys(phraseTranslations.ur).length).toBeGreaterThan(500);
    expect(Object.keys(phraseTranslations.ar).length).toBeGreaterThan(500);
    for (const locale of ["ur", "ar"] as const) {
      const table = phraseTranslations[locale];
      expect(table["Calculated estimate — not a verified mosque time."]).toBeTruthy();
      expect(table["Welcome. Let’s make this yours."]).toBeTruthy();
      expect(table["Sooban Talha"]).toBeTruthy();
      for (const [source, translated] of Object.entries(table)) {
        expect(source).not.toMatch(/â€|Â|Ã|�/);
        expect(translated).not.toMatch(/â€|Â|Ã|�/);
        if (source !== "app-ads.txt" && source !== "⌘K") {
          expect(translated, `${locale}: ${source}`).not.toBe(source);
        }
      }
    }
  });
});
