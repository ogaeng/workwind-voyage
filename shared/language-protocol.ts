import { isLocale, type Locale } from "./copy/locale";

export type ReadyLanguageSetting = { status: "ready"; locale: Locale | null; revision: string };
export type LanguageSetting = ReadyLanguageSetting | { status: "loading" | "invalid" | "error" };
export type LanguageIssue = "loadFailed" | "saveFailed" | "offline" | "conflict";
export type LanguageState = {
  setting: LanguageSetting;
  recommended: Locale;
  draft: Locale;
  applied: Locale | null;
  temporary: Locale | null;
  open: boolean;
  pending: Locale | null;
  issue: LanguageIssue | null;
  online: boolean;
  canRepair?: true;
};

type LanguageTicket = { generation: number; requestId: number };
const commands = ["open", "confirm", "cancel", "retryRead", "retryLoad", "temporary", "saveAgain", "restore", "overwrite"] as const;
export type LanguageIntent = ({ intent: "select"; locale: Locale } | { intent: (typeof commands)[number]; locale?: never });
export type LanguageToFrame = LanguageTicket & (
  { type: "languageState"; state: LanguageState } |
  { type: "languageData"; locale: Locale; json: string }
);
export type LanguageFromFrame = LanguageTicket & (
  ({ type: "languageIntent" } & LanguageIntent) |
  { type: "languageResult"; locale: Locale; ok: boolean }
);

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function counter(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function isLanguageSetting(value: unknown): value is LanguageSetting {
  return record(value) && (value.status === "loading" || value.status === "invalid" || value.status === "error" ||
    (value.status === "ready" && (value.locale === null || isLocale(value.locale)) && typeof value.revision === "string"));
}

export function isLanguageToFrame(value: unknown): value is LanguageToFrame {
  if (!record(value) || !counter(value.generation) || !counter(value.requestId)) return false;
  if (value.type === "languageData") return isLocale(value.locale) && typeof value.json === "string";
  if (value.type !== "languageState" || !record(value.state)) return false;
  const s = value.state;
  return isLanguageSetting(s.setting) && isLocale(s.recommended) && isLocale(s.draft) &&
    (s.applied === null || isLocale(s.applied)) && (s.temporary === null || isLocale(s.temporary)) &&
    typeof s.open === "boolean" && typeof s.online === "boolean" && (s.pending === null || isLocale(s.pending)) &&
    (s.canRepair === undefined || (s.canRepair === true && s.setting.status === "invalid")) &&
    (s.issue === null || s.issue === "loadFailed" || s.issue === "saveFailed" || s.issue === "offline" || s.issue === "conflict");
}

export function isLanguageFromFrame(value: unknown): value is LanguageFromFrame {
  if (!record(value) || !counter(value.generation) || !counter(value.requestId)) return false;
  if (value.type === "languageResult") return isLocale(value.locale) && typeof value.ok === "boolean";
  if (value.type !== "languageIntent") return false;
  if (value.intent === "select") return isLocale(value.locale);
  return value.locale === undefined && commands.some((command) => command === value.intent);
}
