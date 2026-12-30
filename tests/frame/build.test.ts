import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { frameHtml } from "../../client/generated/frame-html";
import { CATALOG } from "../../shared/content";
import { LOCALES } from "../../shared/copy/locale";
import { readBundle } from "../../shared/copy/bundle";
import { locales } from "../../server/generated/locales";
import { language } from "../../shared/generated/language";
import { artCrew } from "../../server/generated/art-crew";
import { artDream } from "../../server/generated/art-dream";
import { artFar } from "../../server/generated/art-far";
import { artFog } from "../../server/generated/art-fog";
import { artNear } from "../../server/generated/art-near";
import { artOff } from "../../server/generated/art-off";

it.each([["build-frame", "build:frame"], ["build-art", "build:art"]])("%s: 묶은 것이 소스와 같다", (file, script) => {
  const r = spawnSync(process.execPath, [`scripts/${file}.mjs`, "--check"], { encoding: "utf8" });
  expect(r.stderr + r.stdout, `npm run ${script}을 다시 돌려야 한다`).not.toMatch(/Error/);
  expect(r.status, `npm run ${script}을 다시 돌려야 한다`).toBe(0);
});

it("한 덩어리 문서이고 바깥을 부르지 않는다", () => {
  expect(frameHtml).toContain("<style>");
  expect(frameHtml).toContain('id="app"');
  expect(frameHtml.match(/<\/script/g)).toHaveLength(1);
  expect(frameHtml).not.toMatch(/<script[^>]+src=|<link|@import|fetch\(|XMLHttpRequest|WebSocket|https?:\/\/(?!www\.w3\.org)/);
  expect(frameHtml.length).toBeLessThan(450_000);
});

it("선택 안내만 먼저 싣고 항구 본문과 구형 입항 후보는 싣지 않는다", () => {
  for (const locale of LOCALES) {
    expect(frameHtml).toContain(language[locale].self);
    const text = readBundle(locales[locale], locale).entries.find(([key]) => key === "ports/salt/text")?.[1];
    if (typeof text !== "string") throw Error(`Missing port text: ${locale}`);
    expect(frameHtml).not.toContain(text);
  }
  expect(frameHtml).not.toContain(CATALOG.naming.last[0][0]);
});

it.each([["near", artNear, "sky-day", 255], ["fog", artFog, "sky-mist", 255], ["crew", artCrew, null, 0], ["far", artFar, "sky-far", 255], ["off", artOff, "sky-off", 255], ["dream", artDream, null, 0]] as const)("art/%s의 그림이 묶음에 모두 크기와 함께 들어 있다", (pack, bundle, sky, h) => {
  const { files } = JSON.parse(bundle) as { files: { name: string; w: number; h: number; b64: string }[] };
  const names = readdirSync(`art/${pack}`).filter((f) => f.endsWith(".webp")).map((f) => f.slice(0, -5)).sort();
  expect(files.map((f) => f.name).sort()).toEqual(names);
  for (const f of files) {
    const bits = Buffer.from(f.b64, "base64").readUInt32LE(21);
    expect([f.w, f.h], f.name).toEqual([(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1]);
  }
  if (sky !== null) expect(files.find((f) => f.name === sky)).toMatchObject({ w: 360, h });
  expect(bundle.length).toBeLessThan(1_000_000);
});
it("묶음들에 같은 이름의 그림이 없다", () => {
  const names = [artNear, artFog, artCrew, artFar, artOff, artDream].flatMap((b) => (JSON.parse(b) as { files: { name: string }[] }).files.map((f) => f.name));
  expect(new Set(names).size).toBe(names.length);
  expect(names).toEqual(expect.arrayContaining(["last-trade", "last-promise", "last-fleet", "last-chart", "foe-redflag"]));
});
