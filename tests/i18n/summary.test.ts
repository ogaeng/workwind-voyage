import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, URL } from "node:url";
import { buildSync } from "esbuild";
import { describe, expect, it } from "vitest";
import { messageRows, sourceRows } from "../../scripts/i18n/source";
import { summaryFor } from "../../shared/copy/summary";
import { CATALOG } from "../../shared/content";
import { startFight } from "../../shared/game/fight";
import { pillLabel, sidebarLabel } from "../../shared/game/view";
import type { View } from "../../shared/schema";
import { T } from "../../shared/text";
import { game, MIN } from "../helpers/game";
import { portView, seaView } from "../helpers/view";

const root = fileURLToPath(new URL("../../", import.meta.url));
const summaryKo = summaryFor("ko");
const firstGenerated = "shared/generated/game-rules.ts";
const run = (name: string, flag: string, cwd = root) => spawnSync(process.execPath, [`scripts/${name}.mjs`, flag], {
  cwd,
  encoding: "utf8",
  maxBuffer: 4 * 1024 ** 2,
});

it("한국어 요약은 원래 순서대로 항구 이름과 사건의 짧은 제목만 담는다", () => {
  const expected = {
    ports: CATALOG.ports.map(({ id, name, dim }) => ({ id, name, dim })),
    events: CATALOG.events.map(({ id, pill }) => ({ id, pill })),
  };
  expect(expected.ports).toHaveLength(21);
  expect(expected.events).toHaveLength(90);
  const { ports, events } = summaryKo;
  expect({ ports, events }).toStrictEqual(expected);
});

it("요약의 수량형은 표시 전 숫자를 읽고, 작업 제목은 문법이나 HTML로 해석하지 않는다", () => {
  const ko = summaryKo.T, en = summaryFor("en").T;
  expect(ko.label.sailing("항구", 1)).toBe(T.label.sailing("항구", 1));
  expect(ko.label.sailing("항구", 2)).toBe(T.label.sailing("항구", 2));
  expect(en.label.sailing("Port", 1)).not.toBe(en.label.sailing("Port", 2));
  const title = "{count}$&<b></script>";
  for (const kind of ["waiting", "asking", "done"] as const) {
    expect(ko.notice[kind](title, 0)).toBe(T.notice[kind](title, 0));
    expect(ko.notice[kind](title, 2)).toBe(T.notice[kind](title, 2));
    expect(en.notice[kind](title, 2)).toContain(title);
  }
});

it.each([["--list", sourceRows], ["--messages", messageRows]] as const)("%s는 번역이나 검수 파일 없이 JSON을 보낸다", (flag, expected) => {
  const cwd = mkdtempSync(join(tmpdir(), "voyage-source-test-"));
  try {
    const script = join(root, "scripts/build-content.mjs");
    const result = spawnSync(process.execPath, [script, flag], { cwd, encoding: "utf8", maxBuffer: 4 * 1024 ** 2 });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stderr).toBe("");
    expect(JSON.parse(result.stdout)).toStrictEqual(expected());
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

it.each(["build-content", "build-frame"])("%s --check는 생성물이 없거나 낡았을 때 파일을 쓰지 않는다", (name) => {
  const cwd = mkdtempSync(join(tmpdir(), "voyage-summary-test-"));
  try {
    for (const path of ["scripts/i18n", "shared", "locales"]) cpSync(join(root, path), join(cwd, path), { recursive: true });
    for (const path of ["scripts/build-content.mjs", "scripts/build-frame.mjs"]) cpSync(join(root, path), join(cwd, path));
    symlinkSync(join(root, "node_modules"), join(cwd, "node_modules"), "junction");
    const path = join(cwd, firstGenerated);
    rmSync(path);
    const missing = run(name, "--check", cwd);
    expect(missing.status, missing.stderr).toBe(1);
    expect(missing.stderr).toContain(firstGenerated);
    expect(existsSync(path)).toBe(false);
    expect(existsSync(join(cwd, "server/generated/locales.ts"))).toBe(false);
    writeFileSync(path, "export const gameRules = {};");
    const stale = run(name, "--check", cwd);
    expect(stale.status, stale.stderr).toBe(1);
    expect(stale.stderr).toContain(firstGenerated);
    expect(readFileSync(path, "utf8")).toBe("export const gameRules = {};");
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

it("Paseo 바깥 클라이언트는 생성된 프레임을 싣고 화면 본문을 별도로 묶지 않는다", () => {
  const { metafile } = buildSync({
    absWorkingDir: root,
    entryPoints: ["index.client.tsx"],
    write: false,
    packages: "external",
    platform: "browser",
    target: "es2020",
    format: "esm",
    bundle: true,
    metafile: true,
    minify: true,
    charset: "utf8",
  });
  const included = Object.values(metafile!.outputs).flatMap(({ inputs }) =>
    Object.entries(inputs).filter(([, { bytesInOutput }]) => bytesInOutput > 0).map(([path]) => path));
  expect(included).toContain("client/generated/frame-html.ts");
  expect(included.filter((path) =>
    /^(?:shared\/content\/|scripts\/i18n\/|shared\/(?:copy\/(?:ui-ko|story-ko)|text)\.ts$|server\/generated\/locales\.ts$)/.test(path)
  )).toEqual([]);
});

describe("Paseo 항해 요약", () => {
  const salt: View["ports"][number] = { id: "salt", region: "near", cell: [1, 1], owner: "blue", known: false, memo: null };
  const arrived = { to: salt.id, sailedMs: 10 * MIN, events: [] };

  it("정박하면 실명을 쓰고, 모르는 항구 ID는 기본 이름을 쓴다", () => {
    const docked = (id: string) => portView({ ports: [{ ...salt, known: true }] }, { place: { at: "port", port: id, bought: {}, errandTaken: false } });
    expect(sidebarLabel(docked("salt"), summaryKo)).toBe(T.label.docked("소금섬"));
    expect(pillLabel(docked("salt"), summaryKo)).toBeNull();
    expect(sidebarLabel(docked("unknown"), summaryKo)).toBe(T.label.docked(T.label.somePort));
  });

  it("미방문 항구를 숨기고 방문 표시만 바뀌어도 실명을 쓴다", () => {
    const ports = [salt];
    const sailing = seaView({ ports }, { ...arrived, sailedMs: 9 * MIN - 1 });
    expect(sidebarLabel(sailing, summaryKo)).toBe(T.label.sailing("짠내 나는 곳", 2));
    expect(pillLabel(sailing, summaryKo)).toBeNull();
    const v = seaView({ ports }, arrived);
    expect(sidebarLabel(v, summaryKo)).toBe(T.label.offPort("짠내 나는 곳"));
    expect(pillLabel(v, summaryKo)).toEqual({ label: T.label.arrived(T.label.somePort) });
    const visited = { ...v, ports: [{ ...salt, known: true }] };
    expect(sidebarLabel(visited, summaryKo)).toBe(T.label.offPort("소금섬"));
    expect(pillLabel(visited, summaryKo)).toEqual({ label: T.label.arrived("소금섬") });
  });

  it("알약에는 도착보다 열린 사건, 사건보다 전투를 먼저 표시한다", () => {
    const open: NonNullable<View["sea"]>["events"][number] = { index: 0, id: "h-smoke", atMs: MIN, state: "open", choice: null, outcome: null, can: [true] };
    const v = seaView({ ports: [salt] }, arrived);
    const inEvent = { ...v, sea: { ...v.sea!, events: [open] } };
    expect(sidebarLabel(inEvent, summaryKo)).toBe(T.label.offPort("짠내 나는 곳"));
    expect(pillLabel(inEvent, summaryKo)).toEqual({ label: "낯선 연기" });
    const battle = seaView({}, { ...arrived, fight: startFight(game(), "raider", 0, () => 0.5) });
    const fighting = { ...inEvent, sea: { ...inEvent.sea, fight: battle.sea!.fight } };
    expect(sidebarLabel(fighting, summaryKo)).toBe(T.label.fighting);
    expect(pillLabel(fighting, summaryKo)).toEqual({ label: T.label.fighting });
    const unknown = { ...v, sea: { ...v.sea!, to: "unknown", events: [{ ...open, id: "unknown" }] } };
    expect(sidebarLabel(unknown, summaryKo)).toBe(T.label.offPort(T.label.somePort));
    expect(pillLabel(unknown, summaryKo)).toEqual({ label: T.label.arrived(T.label.somePort) });
  });

  it("검수한 사건 약칭을 표시하고 읽기 이름에는 긴 제목을 남긴다", () => {
    const v = seaView({ ports: [salt] }, arrived);
    const open: NonNullable<View["sea"]>["events"][number] = {
      index: 0, id: "last-fleet", atMs: MIN, state: "open", choice: null, outcome: null, can: [true],
    };
    const inEvent = { ...v, sea: { ...v.sea!, events: [open] } };
    expect(pillLabel(inEvent, summaryFor("en"))).toEqual({ label: "Flagship!", title: "Flagship Sighted" });
    expect(pillLabel(inEvent, summaryKo)).toEqual({ label: "기함이 나타났다" });
  });
});
