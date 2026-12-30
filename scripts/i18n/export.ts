import type { Locale } from "../../shared/copy/locale";
import type { Value } from "../../shared/copy/patterns";
import type { BriefRow } from "./brief";
import { checkReview } from "./review";
import { loadTranslations } from "./translations";

export type LocaleExport = {
  version: 1;
  locale: Locale;
  entries: [string, Value][];
  short: [string, string][];
  places: [string, number, string][];
};

export function exportLocale(locale: Locale, rows: readonly BriefRow[]): LocaleExport {
  if (locale === "ko") return { version: 1, locale, entries: rows.map(({ key, ko }) => [key, ko]), short: [], places: [] };

  const data = loadTranslations(locale, rows, "all");
  checkReview(locale, rows, "all", data);
  const entries: LocaleExport["entries"] = [];
  const short: LocaleExport["short"] = [];
  for (const { key } of rows) {
    entries.push([key, data.values.get(key)!]);
    const alias = data.short.get(key);
    if (alias !== undefined) short.push([key, alias]);
  }
  const places = data.places.sort(([a, i], [b, j]) => a < b ? -1 : a > b ? 1 : i - j);
  for (const place of places) place[2] = place[2].trim().normalize("NFC");
  return { version: 1, locale, entries, short, places };
}
