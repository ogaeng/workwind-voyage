import { defineTranslations, useTranslation, type PluginI18n } from "@getpaseo/plugin/client";
import { summaryFor, type VoyageSummary } from "../shared/copy/summary";

function registration({ T: { appName, openVoyage, openVoyageTab } }: VoyageSummary) {
  return { appName, openVoyage, openVoyageTab };
}

const simplified = registration(summaryFor("zh-Hans"));
export const voyageTranslations = defineTranslations({ resources: {
  en: registration(summaryFor("en")),
  ko: registration(summaryFor("ko")),
  "zh-CN": simplified,
  "zh-Hans": simplified,
  "zh-Hant": registration(summaryFor("zh-Hant")),
  ja: registration(summaryFor("ja")),
} });

export type AppLanguage = { i18n: PluginI18n };

export function useAppLocale(i18n: PluginI18n): string {
  return useTranslation(voyageTranslations).locale || i18n.locale;
}

export function deviceLocale(): string | undefined {
  try {
    return typeof Intl === "undefined" ? undefined : Intl.DateTimeFormat().resolvedOptions().locale;
  } catch {
    return undefined;
  }
}
