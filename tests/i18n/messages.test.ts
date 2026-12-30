import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, URL } from "node:url";
import { expect, it, vi } from "vitest";
import { checkMessage, type MessageRow } from "../../scripts/i18n/messages";
import * as narrative from "../../scripts/i18n/narrative";
import { messageRows, sourceRows } from "../../scripts/i18n/source";
import * as ui from "../../scripts/i18n/ui";

const root = fileURLToPath(new URL("../../", import.meta.url));
const run = (flags: string[], cwd = root) => spawnSync(process.execPath, ["scripts/build-content.mjs", ...flags], {
  cwd, encoding: "utf8", maxBuffer: 4 * 1024 ** 2,
});

it("추가 목록만 항상 같은 순서로 출력하고 검수 자료를 파일로 쓰지 않는다", () => {
  const cwd = mkdtempSync(join(tmpdir(), "voyage-messages-test-"));
  try {
    for (const path of ["scripts/i18n", "scripts/build-content.mjs", "shared"]) {
      cpSync(join(root, path), join(cwd, path), { recursive: true });
    }
    symlinkSync(join(root, "node_modules"), join(cwd, "node_modules"), "junction");
    const first = run(["--messages"], cwd);
    expect(first.status, first.stderr).toBe(0);
    const listed = JSON.parse(first.stdout);
    expect(listed).toStrictEqual(messageRows());
    expect(listed.map(({ key }: MessageRow) => key)).toEqual(expect.arrayContaining(["ui/label/sailing", "story/0/0"]));
    const second = run(["--messages"], cwd);
    expect(second.status, second.stderr).toBe(0);
    expect(second.stdout).toBe(first.stdout);
    expect(existsSync(join(cwd, "client"))).toBe(false);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

it.each(["--list", "--check"])("--messages와 %s를 동시에 받지 않는다", (flag) => {
  const result = run(["--messages", flag]);
  expect(result.status).toBe(1);
  expect(result.stdout).toBe("");
  expect(result.stderr).toContain("사용법");
});

it("정적 목록과 문장 키가 겹치면 내보내지 않는다", () => {
  const staticRows = sourceRows();
  expect(staticRows).toHaveLength(2129);
  const key = "ui/label/sailing";
  expect(() => messageRows([...staticRows, { ...staticRows[0], key }])).toThrow(`Duplicate copy key: ${key}`);
});

it.each([
  "ui/port/bond/2", "ui/label/sailing", "ui/language/saved", "story/0/0",
  "story/unknown/port", "story/days/many", "trip/scare/half",
])("%s 행이 빠지면 런타임 원문에서 누락된 키를 알려 준다", (key) => {
  const isUi = key.startsWith("ui/");
  const rows = isUi ? ui.uiRows() : narrative.narrativeRows();
  const spy = isUi ? vi.spyOn(ui, "uiRows") : vi.spyOn(narrative, "narrativeRows");
  spy.mockReturnValueOnce(rows.filter((row) => row.key !== key));
  try {
    expect(() => messageRows()).toThrow(`Missing copy key: ${key}`);
  } finally {
    spy.mockRestore();
  }
});

it("잘못된 키·한국어 원문·중복 행은 원문과 대조해 거부한다", () => {
  const key = "ui/label/sailing", wrong = "ui/label/sail";
  const rows = ui.uiRows(), row = rows.find((candidate) => candidate.key === key)!;
  const rest = rows.filter((candidate) => candidate.key !== key);
  const spy = vi.spyOn(ui, "uiRows");
  try {
    spy.mockReturnValueOnce([...rest, { ...row, key: wrong }]);
    expect(() => messageRows()).toThrow(`Unexpected copy key: ${wrong}`);
    spy.mockReturnValueOnce([...rest, { ...row, ko: "{port}까지 {minutes}분 남음" }]);
    expect(() => messageRows()).toThrow(`Mismatched Korean copy: ${key}`);
    spy.mockReturnValueOnce([...rows, row]);
    expect(() => messageRows()).toThrow(`Duplicate copy key: ${key}`);
  } finally {
    spy.mockRestore();
  }
});

it("같은 문장에 나온 수량마다 무엇을 세는지와 언어별 검수 기준을 알려 준다", () => {
  const row = messageRows().find(({ slots }) => Object.values(slots).filter(({ kind }) => kind === "count").length >= 2);
  expect(row).toBeDefined();
  for (const [name, slot] of Object.entries(row!.slots)) {
    if (slot.kind === "count") expect(row!.context).toContain(`{${name}} ${slot.meaning}: 값 예 ${slot.example}`);
  }
  expect(row!.context).toContain("en 0=other, 1=one, 2=other, 1001=other");
  expect(row!.context).toContain("ko·zh-Hans·zh-Hant 0=other, 1=other, 2=other, 1001=other");
});

it("검수할 값의 형식을 지키고 게임 규칙을 번역 필드로 넣지 않는다", () => {
  const row: MessageRow = {
    key: "ui/test/receipt", ko: "{price} · {rate}% · {things}", source: "shared/text.ts", limit: "한 줄",
    speaker: "화면", surface: "본문", context: "거래 결과",
    slots: {
      price: { kind: "money", example: "12,345G", meaning: "받은 금액" },
      rate: { kind: "percent", example: -2.5, meaning: "시세 변화율" },
      things: { kind: "list", example: "소금, 차", meaning: "받은 물건의 목록" },
    },
  };
  checkMessage(row, row.ko);
  const amount = { ...row, slots: { ...row.slots, price: { ...row.slots.price, example: "12,345" } } };
  checkMessage(amount, amount.ko);
  for (const [name, example] of [["price", "12,34G"], ["price", "12,34"], ["rate", Infinity], ["rate", "2%"], ["things", 3], ["things", " "]] as const) {
    const invalid = { ...row, slots: { ...row.slots, [name]: { ...row.slots[name], example } } };
    expect(() => checkMessage(invalid, row.ko)).toThrow(`${row.key}: Invalid example for {${name}}`);
  }
  for (const field of ["id", "when", "chance", "reward"]) {
    const invalid = { ...row, [field]: "배" };
    expect(() => checkMessage(invalid, row.ko)).toThrow(`${row.key}: Unexpected field ${field}`);
  }
});
