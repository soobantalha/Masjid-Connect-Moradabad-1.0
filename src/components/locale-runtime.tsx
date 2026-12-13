"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { usePreferences } from "@/lib/preferences";
import { RTL_LOCALES, type Locale } from "@/lib/i18n";
import { phraseTranslations } from "@/lib/runtime-translations";

type TextState = { source: string; rendered: string };
type AttributeState = Record<string, TextState>;

const textStates = new WeakMap<Text, TextState>();
const attributeStates = new WeakMap<Element, AttributeState>();
const ATTRIBUTES = ["placeholder", "aria-label", "title", "alt"] as const;
const SKIP_SELECTOR = "script,style,noscript,textarea,code,pre,svg,[data-no-translate],.notranslate";

function normalize(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

const localizedDigits = (locale: Locale, value: string | number) => {
  const text = String(value);
  if (locale === "en") return text;
  const offset = locale === "ar" ? 0x0660 : 0x06f0;
  return text.replace(/\d/g, (digit) => String.fromCharCode(offset + Number(digit)));
};

const dateWords: Record<Exclude<Locale, "en">, Record<string, string>> = {
  ur: {
    "February": "فروری", "March": "مارچ", "December": "دسمبر", "Feb": "فروری", "Mar": "مارچ", "Dec": "دسمبر",
    "Expected": "متوقع", "Evening": "شام", "From about": "تخمیناً", "About": "تقریباً",
  },
  ar: {
    "February": "فبراير", "March": "مارس", "December": "ديسمبر", "Feb": "فبراير", "Mar": "مارس", "Dec": "ديسمبر",
    "Expected": "متوقع", "Evening": "المساء", "From about": "من حوالي", "About": "حوالي",
  },
};

function translateDynamic(locale: Exclude<Locale, "en">, source: string) {
  const countdown = source.match(/^(\d+) days, (\d+) hours and (\d+) minutes until the expected first fast\.$/);
  if (countdown) {
    const [, days, hours, minutes] = countdown;
    return locale === "ur"
      ? `متوقع پہلے روزے میں ${localizedDigits(locale, days)} دن، ${localizedDigits(locale, hours)} گھنٹے اور ${localizedDigits(locale, minutes)} منٹ باقی ہیں۔`
      : `${localizedDigits(locale, days)} يومًا و${localizedDigits(locale, hours)} ساعة و${localizedDigits(locale, minutes)} دقيقة حتى الصيام الأول المتوقع.`;
  }
  let translated = source;
  for (const [english, localized] of Object.entries(dateWords[locale])) {
    translated = translated.replace(new RegExp(`\\b${english}\\b`, "g"), localized);
  }
  if (translated !== source) translated = translated.replace(/\d+/g, (digits) => localizedDigits(locale, digits));
  return translated;
}

function translatePhrase(locale: Locale, source: string) {
  if (locale === "en") return source;
  const table = phraseTranslations[locale];
  const exact = table[source];
  if (exact) return exact;
  // A small number of public greetings include the visitor's own name.
  if (source.startsWith("Welcome, ")) {
    const name = source.slice("Welcome, ".length);
    return `${locale === "ur" ? "خوش آمدید،" : "مرحبًا،"} ${name}`;
  }
  if (source.startsWith("Assalamu alaikum, ")) {
    const name = source.slice("Assalamu alaikum, ".length);
    return `${locale === "ur" ? "السلام علیکم،" : "السلام عليكم،"} ${name}`;
  }
  return translateDynamic(locale, source);
}

function renderTextNode(node: Text, locale: Locale) {
  const raw = node.nodeValue ?? "";
  if (!raw.trim()) return;
  const parent = node.parentElement;
  if (!parent || parent.closest(SKIP_SELECTOR)) return;
  let state = textStates.get(node);
  if (!state) {
    state = { source: raw, rendered: raw };
    textStates.set(node, state);
  } else if (raw !== state.rendered && raw !== state.source) {
    // React supplied genuinely new copy; treat it as the new canonical text.
    state.source = raw;
  }
  const source = state.source;
  const leading = source.match(/^\s*/)?.[0] ?? "";
  const trailing = source.match(/\s*$/)?.[0] ?? "";
  const key = normalize(source);
  if (!key) return;
  const translated = translatePhrase(locale, key);
  const next = leading + translated + trailing;
  state.rendered = next;
  if (node.nodeValue !== next) node.nodeValue = next;
}

function renderAttributes(element: Element, locale: Locale) {
  if (element.closest(SKIP_SELECTOR)) return;
  let states = attributeStates.get(element);
  if (!states) {
    states = {};
    attributeStates.set(element, states);
  }
  for (const attribute of ATTRIBUTES) {
    const raw = element.getAttribute(attribute);
    if (!raw?.trim()) continue;
    let state = states[attribute];
    if (!state) {
      state = { source: raw, rendered: raw };
      states[attribute] = state;
    } else if (raw !== state.rendered && raw !== state.source) {
      state.source = raw;
    }
    const translated = translatePhrase(locale, normalize(state.source));
    state.rendered = translated;
    if (element.getAttribute(attribute) !== translated) element.setAttribute(attribute, translated);
  }
}

function walk(root: Node, locale: Locale) {
  if (root.nodeType === Node.TEXT_NODE) {
    renderTextNode(root as Text, locale);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE && root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode(node) {
      if (node.nodeType === Node.ELEMENT_NODE && (node as Element).closest(SKIP_SELECTOR)) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  let current = walker.nextNode();
  while (current) {
    if (current.nodeType === Node.TEXT_NODE) renderTextNode(current as Text, locale);
    else renderAttributes(current as Element, locale);
    current = walker.nextNode();
  }
  if (root instanceof Element) renderAttributes(root, locale);
}

/**
 * Completes the public-site language switch without leaving hardcoded English
 * fragments behind. It only changes text presentation; the canonical source
 * remains English and switching back restores it exactly. Private admin and
 * manager workspaces are intentionally excluded.
 */
export function LocaleRuntime() {
  const { preferences, ready } = usePreferences();
  const pathname = usePathname() ?? "/";
  const locale = preferences.locale;

  useEffect(() => {
    if (!ready) return;
    const privateSurface = pathname.startsWith("/admin") || pathname.startsWith("/manager");
    if (privateSurface) return;
    let frame = 0;
    const apply = () => {
      frame = 0;
      walk(document.body, locale);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(apply);
    };
    apply();
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: [...ATTRIBUTES],
    });
    return () => {
      observer.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [locale, pathname, ready]);

  return null;
}

export function LocaleDirection() {
  const { preferences } = usePreferences();
  return <span hidden data-locale={preferences.locale} data-rtl={RTL_LOCALES.includes(preferences.locale)} />;
}