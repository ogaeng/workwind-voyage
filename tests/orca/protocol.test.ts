import { it, expect } from "vitest";
import { requestSchema, fits, headSchema, stampSchema } from "../../orca/protocol";
const stamp = { epoch: "12345678-1234-4234-8234-123456789012", seq: 1 };
it("행동은 실행 세대, 창, 번호, 행동과 revision이 모두 필요하다", () => {
  const req = { type: "act", stamp, clientId: stamp.epoch, requestId: 1, action: { type: "enter" }, revision: 3 };
  expect(requestSchema.safeParse(req).success).toBe(true);
  for (const bad of [
    { path: "/tmp" },
    { clientId: null },
    { stamp: null },
    { requestId: 0 },
    { type: "open" },
    { action: { type: "run" } },
  ])
    expect(requestSchema.safeParse({ ...req, ...bad }).success).toBe(false);
  expect(requestSchema.safeParse({ type: "head" }).success).toBe(true);
});
it("언어 판과 상태 표지를 구분하고 코드가 아닌 값은 받지 않는다", () => {
  const req = { type: "language", stamp, clientId: stamp.epoch, requestId: 1, locale: "ja", revision: "r1" };
  expect(requestSchema.parse(req)).toEqual(req);
  for (const locale of ["unset", "zh-TW", "ja-JP", "ja_JP", "../ko", null])
    expect(requestSchema.safeParse({ ...req, locale }).success).toBe(false);
  expect(requestSchema.safeParse({ ...req, revision: 1 }).success).toBe(false);
  const head = { stamp, language: { status: "ready", locale: null, revision: "r1" } };
  expect(headSchema.parse(head)).toEqual(head);
  expect(headSchema.parse({ ...head, language: { ...head.language, locale: "ja" } }).language).toEqual({ ...head.language, locale: "ja" });
  expect(headSchema.safeParse({ ...head, language: { ...head.language, locale: "unset" } }).success).toBe(false);
  expect(stampSchema.safeParse(head).success).toBe(false);
});
it("최종 직렬화한 바이트와 객체와 깊이가 모두 한도 안이다", () => {
  for (const max of [64, 256, 1024].map((k) => k * 1024))
    for (const n of [-1, 0, 1]) expect(fits("항" + "x".repeat(max - 5 + n), max)).toBe(n <= 0);
  for (const n of [-1, 0, 1]) {
    expect(
      fits(
        Array.from({ length: 9999 + n }, () => ({})),
        1048576,
      ),
    ).toBe(n <= 0);
    let nested: unknown = 1;
    for (let i = 0; i < 100 + n; i++) nested = [nested];
    expect(fits(nested, 1048576)).toBe(n <= 0);
  }
});
