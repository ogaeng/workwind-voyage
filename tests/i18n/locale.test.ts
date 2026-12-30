import { expect, it, vi } from "vitest";
import { isLocale, LOCALES, recommend, type Locale } from "../../shared/copy/locale";
import { localeInput } from "../../shared/messages";

it.each<[unknown, Locale]>([
  ["ko_KR", "ko"], ["EN-gb", "en"], ["zh", "zh-Hans"], ["zh-CN", "zh-Hans"],
  ["zh-SG", "zh-Hans"], ["zh-Hans-TW", "zh-Hans"], ["zh-TW", "zh-Hant"],
  ["zh-HK", "zh-Hant"], ["zh-MO", "zh-Hant"], ["zH_hAnT_cn", "zh-Hant"],
  ["zh-Hant-TW-u-nu-hanidec", "zh-Hant"], ["zh-CN-x-test", "zh-Hans"],
  ["ja", "ja"], ["ja-JP", "ja"], ["ja_JP", "ja"],
])("앱 언어 %s를 %s로 추천한다", (app, expected) => {
  expect(recommend(app, "ko")).toBe(expected);
});

it.each(["english", "en-not_a_language", "zh--TW", "zh-TW-Hant", "zh-Latn-TW", "ja--JP", "ja-JP-Jpan", "ja-JP-u", "es", "", null, 17, {}])(
  "지원하지 않거나 깨진 앱 언어 %s는 기기 언어에게 넘긴다", (app) => {
    expect(recommend(app, "zh-TW")).toBe("zh-Hant");
  },
);

it("앱을 먼저 보고, 단서가 없으면 영어를 추천하며 Intl 없이도 동작한다", () => {
  vi.stubGlobal("Intl", undefined);
  try {
    expect(recommend("en", "zh-TW")).toBe("en");
    expect(recommend(undefined, "zh_HK")).toBe("zh-Hant");
    expect(recommend("es-ES", "ja_JP")).toBe("ja");
    expect(recommend("en", "ja-JP")).toBe("en");
    expect(recommend(undefined, undefined)).toBe("en");
  } finally {
    vi.unstubAllGlobals();
  }
});

it("저장하거나 자료를 요청하는 코드는 추천값처럼 정규화하지 않는다", () => {
  for (const locale of LOCALES) {
    expect(isLocale(locale)).toBe(true);
    expect(localeInput.safeParse({ locale }).success).toBe(true);
  }
  expect(localeInput.safeParse({ locale: "ko", path: "ignored.json" }).success).toBe(false);
  for (const locale of ["ko_KR", "EN", "zh-TW", "zh-hant", "ja-JP", "ja_JP", "JA", "unset", "", null]) {
    expect(isLocale(locale)).toBe(false);
    expect(localeInput.safeParse({ locale }).success).toBe(false);
  }
});
