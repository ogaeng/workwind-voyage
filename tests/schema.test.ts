import { describe, expect, it, vi } from "vitest";
import { actionSchema, nameSchema, pastSchema, savedStateSchema, viewSchema } from "../shared/schema";
import { fromFrameSchema } from "../shared/frame-protocol";
import { actInput, artInput, prefsSchema, seenInput } from "../shared/messages";
import { atSea, game } from "./helpers/game";

const saved = (g: unknown) => ({ version: 5, game: g, codex: [], tales: {}, captains: [], clock: { at: 0, agents: {}, titles: {} }, notices: [] });
const ok = (v: unknown) => savedStateSchema.safeParse(v).success;

describe("저장 형식", () => {
  it("꿈을 고르지 않은 선장은 완료 기록을 가질 수 없다", () => {
    const g = game();
    g.captain.done = { choice: 0 };
    expect(ok(saved(g))).toBe(false);
    g.captain.dream = "trade";
    expect(ok(saved(g))).toBe(true);
  });
  it("정박과 항해가 통과하고 값이 그대로다", () => {
    for (const g of [game(), atSea()]) expect(savedStateSchema.parse(saved(g))).toEqual(saved(g));
  });
  it("다른 버전은 거부한다", () => expect(ok({ ...saved(game()), version: 1 })).toBe(false));
  it("음수 돈과 모르는 교역품은 거부한다", () => {
    expect(ok(saved(game({ money: -1 })))).toBe(false);
    expect(ok(saved({ ...game(), goods: { gold: 1 } }))).toBe(false);
    expect(ok(saved(game({ goods: { salt: 0.5 } })))).toBe(false);
  });
});

it("행동의 수는 1 이상의 정수다", () => {
  const buy = (count: number) => actionSchema.safeParse({ type: "buy", good: "salt", count }).success;
  expect([buy(1), buy(0), buy(1.5), buy(-1)]).toEqual([true, false, false, false]);
});

it.each([[undefined, false], [-1, false], [0.5, false], [0, true], [3, true]] as const)(
  "화면과 서버는 행동 번호 %s를 똑같이 검사한다", (revision, ok) => {
    const input = { action: { type: "enter" }, revision, epoch: crypto.randomUUID() };
    expect(actInput.safeParse(input).success).toBe(ok);
    expect(fromFrameSchema.safeParse({ type: "action", ...input }).success).toBe(ok);
  },
);

it("입항의 이름은 선택 사항이고 두 전송 경로 모두 지명 규칙을 적용한다", () => {
  const enter = { type: "enter", lastName: ` ${"늦잠 섬".normalize("NFD")} ` };
  const packet = { action: enter, revision: 1, epoch: crypto.randomUUID() };
  expect(actInput.safeParse({ action: enter, revision: 1 }).success).toBe(false);
  expect(actInput.safeParse({ ...packet, epoch: "invalid" }).success).toBe(false);
  expect(actionSchema.parse({ type: "enter" })).toEqual({ type: "enter" });
  expect(actInput.parse(packet).action).toEqual({ type: "enter", lastName: "늦잠 섬" });
  expect(fromFrameSchema.parse({ type: "action", ...packet })).toMatchObject({ epoch: packet.epoch, action: { type: "enter", lastName: "늦잠 섬" } });
  expect(fromFrameSchema.safeParse({ type: "action", action: enter, revision: 1 }).success).toBe(false);
  for (const lastName of [null, "", "123456789", `x${"\u0301".repeat(32)}`]) {
    const bad = { ...packet, action: { type: "enter", lastName } };
    expect(actInput.safeParse(bad).success).toBe(false);
    expect(fromFrameSchema.safeParse({ type: "action", ...bad }).success).toBe(false);
  }
});

it("빈 대상은 열거나 읽었다고 표시할 수 없다", () => {
  expect(seenInput.safeParse({ agentId: "" }).success).toBe(false);
  expect(fromFrameSchema.safeParse({ type: "goto", agentId: "" }).success).toBe(false);
});

it("절전 기본값은 저장 설정에만 적용한다", () => {
  expect(prefsSchema.parse({})).toEqual({ saver: false });
  expect(fromFrameSchema.safeParse({ type: "prefs" }).success).toBe(false);
});

it("등록된 여섯 그림 묶음만 요청한다", () => {
  for (const pack of ["near", "fog", "crew", "far", "off", "dream"]) {
    expect(artInput.safeParse({ pack }).success).toBe(true);
  }
  expect(artInput.safeParse({ pack: "deep" }).success).toBe(false);
});

describe("선장의 이름", () => {
  const ok = (s: string) => nameSchema.safeParse(s).success;
  it("앞뒤 빈칸을 떼고 여덟 글자까지 받는다. 이모지도 한 글자다", () => {
    expect(nameSchema.parse("  보라 ")).toBe("보라");
    expect([ok("가나다라마바사아"), ok("🐳".repeat(8)), ok("돌 고래")]).toEqual([true, true, true]);
    expect([ok("👨‍👩‍👧".repeat(3)), ok("⚓️".repeat(8)), ok("⚓️".repeat(9))]).toEqual([true, true, false]); // 여러 조각으로 된 그림 글자
    expect([ok("🇰🇷".repeat(8)), ok("🇰🇷".repeat(9)), ok("👍🏽".repeat(8)), ok("가나다라마바사아".normalize("NFD"))]).toEqual([true, false, true, true]);
  });
  it("빈칸만, 보이지 않는 글자만, 줄바꿈과 제어 문자, 아홉 글자는 받지 않는다", () => {
    for (const s of ["", "   ", "\u200b", "가\n나", "가\u0007나", "가\u2028나", "가나다라마바사아자", "🐳".repeat(9), "\u3164", "\u115f\u1160", "\uffa0", "\u2800", "가" + "\u0301".repeat(200)]) expect(ok(s), JSON.stringify(s)).toBe(false);
  });
});

it("이름 규칙이 바뀌어도 저장된 이름은 그대로 연다", () => {
  expect(viewSchema.shape.captain.shape.name.safeParse("\u3164").success).toBe(true);
  expect(pastSchema.shape.name.safeParse("\u3164").success).toBe(true);
});
it("이름 규칙은 앱의 엔진에 없는 Intl.Segmenter를 쓰지 않는다", async () => {
  const had = Intl.Segmenter; vi.resetModules();
  try { Object.assign(Intl, { Segmenter: undefined }); expect((await import("../shared/schema")).nameSchema.safeParse("보라").success).toBe(true); }
  finally { Object.assign(Intl, { Segmenter: had }); }
});
