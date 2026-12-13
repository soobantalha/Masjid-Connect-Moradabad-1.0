import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { PreferencesProvider, usePreferences } from "@/lib/preferences";
import { LocaleRuntime } from "@/components/locale-runtime";
import { phraseTranslations } from "@/lib/runtime-translations";

function LanguageSwitch() {
  const { updatePreferences } = usePreferences();
  return <><button onClick={() => updatePreferences({ locale: "ar" })}>Arabic</button><button onClick={() => updatePreferences({ locale: "en" })}>English</button></>;
}

describe("public locale runtime", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => window.setTimeout(() => callback(Date.now()), 0));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => window.clearTimeout(id));
    localStorage.clear();
    localStorage.setItem("mcm-visitor-preferences-v1", JSON.stringify({ locale: "ur", theme: "light", textScale: "normal", notifications: {} }));
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("translates public text and attributes without leaving English fragments", async () => {
    await act(async () => {
      root.render(
        <PreferencesProvider>
          <div>
            <h1>Mosque directory</h1>
            <p>Find a mosque</p>
            <input placeholder="Search by mosque or locality" />
          </div>
          <LanguageSwitch />
          <LocaleRuntime />
        </PreferencesProvider>,
      );
    });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 30)); });
    expect(container.querySelector("h1")?.textContent).toBe(phraseTranslations.ur["Mosque directory"]);
    expect(container.querySelector("p")?.textContent).toBe(phraseTranslations.ur["Find a mosque"]);
    expect(container.querySelector("input")?.getAttribute("placeholder")).toBe(phraseTranslations.ur["Search by mosque or locality"]);

    const arabicButton = [...container.querySelectorAll("button")].find((button) => button.textContent === "Arabic" || button.textContent === "عربی")!;
    await act(async () => arabicButton.click());
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 30)); });
    expect(container.querySelector("h1")?.textContent).toBe(phraseTranslations.ar["Mosque directory"]);
    expect(document.documentElement.dir).toBe("rtl");

    const englishButton = [...container.querySelectorAll("button")].find((button) => button.textContent === "English" || button.textContent === "الإنجليزية")!;
    await act(async () => englishButton.click());
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 30)); });
    expect(container.querySelector("h1")?.textContent).toBe("Mosque directory");
    expect(container.querySelector("input")?.getAttribute("placeholder")).toBe("Search by mosque or locality");
    expect(document.documentElement.dir).toBe("ltr");
  });
});
