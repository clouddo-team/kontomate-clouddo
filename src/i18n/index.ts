// UI translations. English (locales/en.ts) is the source: its keys type every t() call, and every
// other locale must provide exactly those keys (TypeScript fails the build otherwise).
//
//   t("dashboard.netWorth")                         → "Net worth"
//   t("portfolio.positions", { count: 7 })          → "7 positions" ({count, plural, one {...} other {...}})
//   tNode("dashboard.empty", { link: <Link …/> })   → text with React elements in it
//
// Like the theme and "hide amounts", the active language lives at module level so plain functions
// (format.ts, nav labels, API errors) can translate too; App subscribes to useLanguage(), so a switch
// re-renders the whole tree. Adding a language: copy locales/en.ts, translate it, add it to LANGUAGES.
import { createElement, Fragment, type ReactNode } from "react";
import type { MessageKey, Messages } from "./locales/en";

export type { MessageKey } from "./locales/en";

export const LANGUAGES = [
  { code: "en", name: "English", intl: "en-GB" },
  { code: "bg", name: "Български", intl: "bg-BG" },
  { code: "de", name: "Deutsch", intl: "de-DE" },
  { code: "es", name: "Español", intl: "es-ES" },
  { code: "fr", name: "Français", intl: "fr-FR" },
  { code: "it", name: "Italiano", intl: "it-IT" },
  { code: "pl", name: "Polski", intl: "pl-PL" },
  { code: "ro", name: "Română", intl: "ro-RO" },
] as const;

export type Lang = (typeof LANGUAGES)[number]["code"];

const STORAGE_KEY = "kontomate-lang";
const CODES = LANGUAGES.map((l) => l.code) as readonly string[];
export const isLang = (v: unknown): v is Lang => typeof v === "string" && CODES.includes(v);

// One chunk per language, loaded on demand.
const LOADERS: Record<Lang, () => Promise<{ default: Messages }>> = {
  en: () => import("./locales/en"),
  bg: () => import("./locales/bg"),
  de: () => import("./locales/de"),
  es: () => import("./locales/es"),
  fr: () => import("./locales/fr"),
  it: () => import("./locales/it"),
  pl: () => import("./locales/pl"),
  ro: () => import("./locales/ro"),
};

let current: Lang = "en";
let messages: Messages | null = null;

export const getLanguage = (): Lang => current;
/** BCP-47 locale for Intl (numbers, dates, plurals). */
export const intlLocale = (): string => LANGUAGES.find((l) => l.code === current)?.intl ?? "en-GB";

/** Saved choice, else the browser's first supported language, else English. */
export function detectLanguage(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLang(saved)) return saved;
  } catch { /* storage blocked */ }
  for (const tag of navigator.languages ?? [navigator.language]) {
    const base = tag?.slice(0, 2).toLowerCase();
    if (isLang(base)) return base;
  }
  return "en";
}

/** Loads and switches the language (LanguageProvider calls this). */
export async function activate(lang: Lang) {
  messages = (await LOADERS[lang]()).default;
  current = lang;
  document.documentElement.lang = lang;
}

export const saveLanguage = (lang: Lang) => {
  try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* storage blocked */ }
};

/** Call once before the first render (main.tsx). */
export const initI18n = () => activate(detectLanguage());

const pluralRules = new Map<string, Intl.PluralRules>();
function pluralCategory(n: number): string {
  const loc = intlLocale();
  if (!pluralRules.has(loc)) pluralRules.set(loc, new Intl.PluralRules(loc));
  return pluralRules.get(loc)!.select(n);
}

type Params = Record<string, string | number>;

/** "{count, plural, =0 {none} one {# item} few {# items} other {# items}}" and "{name}". */
function format(message: string, params?: Params): string {
  let out = message.replace(/\{(\w+), plural,((?:[^{}]|\{[^{}]*\})*)\}/g, (_m, name: string, body: string) => {
    const n = Number(params?.[name] ?? 0);
    const options: Record<string, string> = {};
    body.replace(/(=?\w+)\s*\{([^{}]*)\}/g, (_o, k: string, v: string) => { options[k] = v; return ""; });
    const chosen = options[`=${n}`] ?? options[pluralCategory(n)] ?? options.other ?? "";
    return chosen.replace(/#/g, new Intl.NumberFormat(intlLocale()).format(n));
  });
  if (params) out = out.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m));
  return out;
}

export function t(key: MessageKey, params?: Params): string {
  const message = messages?.[key];
  return message === undefined ? key : format(message, params);
}

/** For keys built at runtime (error codes, category codes): undefined when there is no such key. */
export function tMaybe(key: string, params?: Params): string | undefined {
  const message = (messages as Record<string, string> | null)?.[key];
  return message === undefined ? undefined : format(message, params);
}

/** Like t(), but {placeholders} may be React elements (links, bold text). */
export function tNode(key: MessageKey, params: Record<string, ReactNode>): ReactNode {
  const text = messages?.[key] ?? key;
  const parts = text.split(/(\{\w+\})/g);
  return parts.map((part, i) => {
    const name = /^\{(\w+)\}$/.exec(part)?.[1];
    return createElement(Fragment, { key: i }, name && name in params ? params[name] : part);
  });
}
