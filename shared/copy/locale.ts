export const LOCALES = ["ko", "en", "zh-Hans", "zh-Hant", "ja"] as const;
export type Locale = (typeof LOCALES)[number];

export function isLocale(value: unknown): value is Locale {
  return (LOCALES as readonly unknown[]).includes(value);
}

// 언어·문자·지역을 먼저 읽고, 뒤의 변형과 확장은 추천에 쓰지 않는다.
const tag = /^(ko|en|zh|ja)(?:-([a-z]{4}))?(?:-([a-z]{2}|[0-9]{3}))?((?:-(?:[a-z0-9]{5,8}|[0-9][a-z0-9]{3}))*)((?:-[0-9a-wy-z](?:-[a-z0-9]{2,8})+)*)(?:-x(?:-[a-z0-9]{1,8})+)?$/;

function fromTag(value: unknown): Locale | undefined {
  if (typeof value !== "string" || !/^[a-z0-9_-]+$/i.test(value)) return;
  const match = tag.exec(value.toLowerCase().replace(/_/g, "-"));
  if (!match || match[0].length !== value.length) return;
  const [, language, script, region, variants, extensions] = match;
  if (variants && /(-[a-z0-9]{4,8})(?=-|$).*\1(?=-|$)/.test(variants)) return;
  if (extensions && /(-[a-z0-9])(?=-).*\1(?=-)/.test(extensions)) return;
  if (language === "ko" || language === "en" || language === "ja") return language;
  if (script === "hans") return "zh-Hans";
  if (script === "hant") return "zh-Hant";
  if (script !== undefined) return;
  return region === "tw" || region === "hk" || region === "mo" ? "zh-Hant" : "zh-Hans";
}

export function recommend(app: unknown, device: unknown): Locale {
  return fromTag(app) ?? fromTag(device) ?? "en";
}
