import { readFileSync, readdirSync } from "node:fs";
import { PluginTranslationRuntime } from "@getpaseo/plugin/client/host";
import { findSvgIconProblem } from "@getpaseo/plugin";
import { voyageIcon } from "../../client/voyage-icon";
import { expect, it, vi } from "vitest";
import { deviceLocale, voyageTranslations } from "../../client/translations";
import { recommend } from "../../shared/copy/locale";
import { summaryFor } from "../../shared/copy/summary";

const src = (f: string) => readFileSync(f, "utf8");

it("입구 파일이 모두 있고 휴대폰 앱에서 없는 것을 쓰지 않는다", () => {
  const files = readdirSync("client").filter((f) => f.endsWith(".tsx")).sort();
  expect(files).toEqual(["entry.tsx", "game.tsx", "state.tsx"]);
  for (const f of [...files.map((f) => `client/${f}`), "index.client.tsx"]) expect(src(f), f).not.toMatch(/\b(document|window|localStorage)\b/);
});
it("같은 등록 메시지는 게임 저장값과 관계없이 현재 앱 언어를 따른다", ({ onTestFinished }) => {
  let app = "en";
  const runtime = new PluginTranslationRuntime({ getLocale: () => app, subscribe: () => () => {} });
  onTestFinished(() => runtime.dispose());
  const keys = ["appName", "openVoyage", "openVoyageTab"] as const;
  const titles = keys.map((key) => voyageTranslations.message(key));
  for (const [appLocale, gameLocale] of [
    ["en", "en"], ["ko", "ko"], ["zh-CN", "zh-Hans"], ["zh-Hant", "zh-Hant"], ["ja", "ja"], ["ja-JP", "ja"],
  ] as const) {
    app = appLocale;
    expect(titles.map((title) => runtime.resolve(title))).toEqual(keys.map((key) => summaryFor(gameLocale).T[key]));
  }
  app = "zh-CN";
  expect(runtime.resolve(titles[1])).not.toBe(summaryFor("en").T.openVoyage);
});

it("기기 Intl이 지원되지 않아도 앱 언어를 사용할 수 있다", ({ onTestFinished }) => {
  const format = vi.spyOn(Intl, "DateTimeFormat").mockImplementation(() => { throw new Error("unsupported"); });
  onTestFinished(() => format.mockRestore());
  expect(recommend("ko-KR", deviceLocale())).toBe("ko");
});

it("한국어 글은 T에서만 가져온다", () => {
  for (const f of ["client/entry.tsx", "client/game.tsx", "client/state.tsx", "index.client.tsx"]) {
    const code = src(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(code, f).not.toMatch(/[가-힣]/);
  }
});
it("사이드바, 알약, 화면, 탭, 명령 둘을 달고 모두 치운다", async () => {
  const code = src("index.client.tsx");
  for (const s of ["addSidebarHeaderItem", "addComposerPillItem", "addScreen", "addWorkspacePanel"]) expect(code).toContain(s);
  expect(findSvgIconProblem(voyageIcon.svg)).toBeNull();
  expect(code.match(/addCommandCenterItem/g)).toHaveLength(2);
});

it("항해 탭은 우측 패널에도 둘 수 있고, 알약과 명령은 접힌 패널을 편다", () => {
  expect(src("index.client.tsx")).toContain('locations: ["workspace", "explorer"]');
  expect(src("index.client.tsx")).toContain("openVoyageTab(ctx.workspaceLayout)");
  expect(src("client/entry.tsx")).toContain("layout.explorer.show()");
});

it("요약 글자 크기를 지키고 서버에 그림을 등록한다", () => {
  expect(src("client/game.tsx")).toContain("Math.max(14,");
  expect(src("index.server.ts")).toMatch(/near: artNear, fog: artFog, crew: artCrew/);
});

it("끊긴 것은 구독과 호스트 연결을 함께 보고 안다", () => {
  expect(src("client/state.tsx")).toContain("isOnline(sub.status, useHosts(), hostId)");
  for (const f of ["client/entry.tsx", "client/game.tsx"]) expect(src(f), f).not.toMatch(/useVoyage\(\)/);
});
