import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { briefRows, enrichBrief } from "../../scripts/i18n/brief";
import { messageRows, sourceRows } from "../../scripts/i18n/source";
import { FAR_DISCOVERIES } from "../../shared/content/far";

const staticRows = sourceRows();
const messages = messageRows(staticRows);
const concepts: unknown = JSON.parse(readFileSync("locales/brief.ko.json", "utf8"));
const expectedBatches = { world: [454, 16], events: [895, 23], people: [361, 30], goods: [130, 1], guide: [160, 5], legacy: [194, 20], ui: [741, 55] };

it("브리프는 한국어, 원문 순서와 표시 번호를 그대로 보존한다", () => {
  const rows = briefRows();
  expect(rows.map(({ key, ko }) => [key, ko])).toStrictEqual([...staticRows, ...messages].map(({ key, ko }) => [key, ko]));
  expect(rows).toHaveLength(2935);
  expect(rows.filter(({ key }) => key.startsWith("ui/language/")).every(({ batch, pilot }) => batch === "ui" && !pilot)).toBe(true);
  expect(rows.filter(({ key }) => key.startsWith("ui/port/bond/")).map(({ key }) => key)).toEqual(["ui/port/bond/1", "ui/port/bond/2"]);
  for (const row of rows.slice(0, staticRows.length)) {
    expect(row.source, row.key).toMatch(/^shared\/content\/\w+\.ts .+/);
    expect(row.slots, row.key).toEqual({});
  }
  for (const [batch, [total, pilot]] of Object.entries(expectedBatches)) {
    const group = rows.filter((row) => row.batch === batch);
    expect(group).toHaveLength(total);
    expect(group.filter((row) => row.pilot)).toHaveLength(pilot);
  }
  expect(rows.filter((row) => row.pilot).filter((row) => row.key.startsWith("story/"))).toHaveLength(10);
  expect(rows.filter((row) => row.pilot).filter((row) => row.key.startsWith("trip/"))).toHaveLength(2);
});

it("시범 목록은 승인된 키 집합과 정확히 일치한다", () => {
  const rows = briefRows();
  const expected = `
ui/appName ui/openVoyage ui/openVoyageTab ui/ship/first ui/port/bosun lines/first lines/blow/0 lines/calm/0 tips/depart ports/salt/name ports/salt/dim ports/salt/text ports/salt/person/name ports/salt/person/hello ports/dark/name ports/dark/dim ports/cloud/name ports/cloud/dim ports/dawnstep/name ports/dawnstep/dim
trip/supply trip/bounty
 good/salt/name ui/money ui/credit ui/port/buy ui/port/sell ui/port/supply ui/port/owned ui/port/pieces ui/port/all ui/port/quantity ui/port/deal/gain ui/port/warnSome/at ui/port/need/short ui/port/tradeLabel/priced ui/port/tradeLabel/unpriced ui/port/tailwind/immediate ui/port/tailwind/minutes jobs/g-feast/ask jobs/g-feast/thanks ui/jobs/give ui/jobs/reward
 events/x-land/choices/2/outcomes/3/text events/o-land/choices/0/outcomes/0/text discoveries/nap/tale discoveries/nap/name ui/tag/longer ui/tag/odds/findHigh ui/isles/cellLabel
 events/last-fleet/pill events/last-fleet/text events/last-fleet/choices/0/label foes/redfox/name foes/redfox/tell/brace foes/redfox/hint ui/fight/move/iron ui/fight/move/slip ui/fight/side/hull ui/fight/damage ui/fight/loss ui/fight/repair ui/fight/gain ui/fight/skill ui/fight/skillLabel ui/fight/turn
 names/0 names/1 names/2 naming/heads/0 discoveries/rapids/tail naming/last/0/0 naming/last/1/0 naming/last/2/0 naming/lastTail lines/namedLast dream/chart/name dream/chart/done story/0/2 story/2/3 story/5/1 story/6/8 story/6/9 story/6/10 story/6/11 story/7/2 story/days/one story/days/many
 ui/label/sailing ui/label/somePort ui/label/arrived ui/label/fighting ui/label/docked ui/label/offPort ui/notice/asking/more ui/notice/waiting/only ui/notice/done/more ui/notice/anonymous ui/notice/confirm ui/buttons/goto ui/buttons/reopen ui/buttons/saver ui/problem/newer ui/problem/offline ui/chart/exitFrom ui/chart/exit/fog ui/chart/exitLabel`.trim().split(/\s+/);
  for (const id of ["star", "gull", "scope", "boom", "ladle", "needle", "coin", "ledger"]) expected.push(`crew/${id}/name`, `crew/${id}/hello`);
  for (const id of ["star", "gull", "ledger"]) expected.push(`tales/${id}/0/title`, `tales/${id}/0/said/0`, `tales/${id}/0/said/1`);
  for (const { key } of staticRows) if (/^events\/(h-smoke|last-chart)\//.test(key)) expected.push(key);
  expect(expected).toHaveLength(150);
  expect(rows.filter((row) => row.pilot).map((row) => row.key).sort()).toEqual(expected.sort());
});

it("관계는 화면 순서가 아닌 실제 선택·결과와 사용처를 연결한다", () => {
  const rows = new Map(briefRows().map((row) => [row.key, row]));
  const pass = "events/h-smoke/choices/1/label";
  const beside = "events/x-land/choices/2/outcomes/3/text";
  const found = "events/o-land/choices/0/outcomes/0/text";
  expect(rows.get(pass)).toMatchObject({ source: expect.stringContaining("shared/content/events.ts"), context: expect.stringContaining("그대로 지나침"), related: expect.arrayContaining(["events/h-smoke/text", "events/h-smoke/choices/1/outcomes/0/text"]) });
  expect(rows.get(beside)).toMatchObject({ source: expect.stringContaining("shared/content/far.ts"), context: expect.stringContaining("옆 칸에 미발견 섬") });
  expect(rows.get(found)).toMatchObject({ source: expect.stringContaining("shared/content/off.ts"), context: expect.stringContaining("발견 조건") });
  expect(rows.get("events/h-smoke/choices/0/label")?.context).toContain("5분");
  expect(rows.get("events/h-smoke/choices/0/outcomes/1/text")?.context).toContain("3개");
  expect(rows.get("events/last-fleet/choices/0/label")?.related).not.toEqual(expect.arrayContaining([expect.stringContaining("last-fleet/choices/0/outcomes")]));
  for (const [a, b] of [
    ["jobs/g-feast/ask", "jobs/g-feast/thanks"], ["tales/star/0/title", "tales/star/0/said/1"],
    ["dream/chart/done", "story/6/9"], ["events/last-chart/choices/0/outcomes/0/text", "story/6/9"],
    ["ui/port/buy", "ui/port/tradeLabel/priced"], ["ui/chart/exit/fog", "ui/chart/exitLabel"],
  ]) {
    expect(rows.get(a)?.related, a).toContain(b);
    expect(rows.get(b)?.related, b).toContain(a);
  }
  expect(rows.get("ui/appName")?.concepts).toEqual(["voyage"]);
  for (const { key, related, sourceHash } of rows.values()) {
    expect(related.every((other) => other !== key && rows.has(other)), key).toBe(true);
    expect(new Set(related).size, key).toBe(related.length);
    expect(sourceHash, key).toMatch(/^[a-f0-9]{64}$/);
  }
});

it("같은 원문의 보상 맥락을 바꾸면 해당 행의 해시만 바뀐다", () => {
  const key = "tales/star/0/said/0";
  const baseline = briefRows();
  const changed = enrichBrief(staticRows.map((row) => row.key === key ? { ...row, context: "보상은 2골드" } : row), messages, concepts);
  expect(changed.filter((row, i) => row.sourceHash !== baseline[i].sourceHash).map((row) => row.key)).toEqual([key]);
  expect(changed.find((row) => row.key === key)?.ko).toBe(baseline.find((row) => row.key === key)?.ko);
});

it("발견물의 지급 조건과 품목 수량을 기록하고 보상이 바뀌면 본문만 다시 검수한다", () => {
  const nap = FAR_DISCOVERIES.find(({ id }) => id === "nap")!;
  const gift = nap.gift;
  const key = "discoveries/nap/text";
  const before = briefRows();
  const original = before.find((row) => row.key === key)!;
  expect(original.context).toContain("cotton 최대 3개");
  expect(original.context).toContain("빈 창고 칸만큼");
  expect(original.context).toContain("발견했을 때");
  try {
    nap.gift = { kind: "goods", good: "cotton", size: "l" };
    const after = briefRows();
    const updated = after.find((row) => row.key === key)!;
    expect(updated.ko).toBe(original.ko);
    expect(updated.context).toContain("cotton 최대 5개");
    expect(after.filter((row, i) => row.sourceHash !== before[i].sourceHash).map((row) => row.key)).toEqual([key]);
  } finally {
    nap.gift = gift;
  }
  const context = (id: string) => before.find((row) => row.key === `discoveries/${id}/text`)?.context;
  expect(context("clock")).toContain("60골드");
  expect(context("whale")).toContain("hold-whale");
  expect(context("whale")).toContain("이미 보유하면");
});

it("중복 키와 개념, 존재하지 않는 연결과 미분류 키를 거부한다", () => {
  expect(() => enrichBrief([...staticRows, staticRows[0]], messages, concepts)).toThrow(/Duplicate.*ports/);
  expect(() => enrichBrief(staticRows, [...messages, { ...messages[0], key: "미분류/원문" }], concepts)).toThrow(/미분류\/원문/);
  expect(() => enrichBrief(staticRows, messages, [["개념", "뜻", "구별", ["없는/키"]]])).toThrow(/없는\/키/);
  expect(() => enrichBrief(staticRows, messages, Array(2).fill(["개념", "뜻", "구별", ["ui/appName"]]))).toThrow(/개념/);
  expect(() => enrichBrief(staticRows, messages.filter(({ key }) => key !== "ui/port/tradeLabel/priced"), concepts)).toThrow(/ui\/port\/tradeLabel\/priced/);
});

it("--brief는 일관된 JSON만 출력하고 다른 옵션과 섞이지 않는다", () => {
  const run = (...args: string[]) => spawnSync(process.execPath, ["scripts/build-content.mjs", ...args], { encoding: "utf8", maxBuffer: 8 * 1024 ** 2 });
  const first = run("--brief");
  const second = run("--brief");
  expect(first.stderr).toBe("");
  expect(first.status).toBe(0);
  expect(second.status).toBe(0);
  expect(second.stdout).toBe(first.stdout);
  expect(JSON.parse(first.stdout)).toEqual(briefRows());
  for (const args of [["--brief", "--list"], ["--messages", "--brief"], ["--export", "ko", "all"], ["--validate", "ko", "all"], ["--review", "en", "--check"], ["--preview", "en", "Pilot"]]) {
    const result = run(...args);
    expect(result.status, args.join(" ")).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("사용법");
  }
});
