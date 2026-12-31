import { defineTranslations, useTranslation, type PluginI18n } from "@getpaseo/plugin/client";
import { summaryFor, type VoyageSummary } from "../shared/copy/summary";
import type { Locale } from "../shared/copy/locale";

// 구판 서버에서는 항해 자료를 받지 못하므로 본문을 불러오기 전에도 읽을 수 있어야 한다.
export const connectionHelp: Record<Locale, string> = {
  ko: "항해에 연결할 수 없습니다. 업데이트했다면 서버와 화면을 같은 버전으로 맞추고 플러그인을 다시 불러오세요.",
  en: "Can't connect to the voyage. If you updated, install matching server and client versions and reload the plugin.",
  "zh-Hans": "无法连接航程。如果刚更新过，请将服务端和客户端更新到同一版本，然后重新加载插件。",
  "zh-Hant": "無法連線至航程。若剛更新過，請將伺服器端與用戶端更新至相同版本，再重新載入外掛程式。",
  ja: "航海に接続できません。更新した場合はサーバーとクライアントのバージョンをそろえ、プラグインを再読み込みしてください。",
};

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
