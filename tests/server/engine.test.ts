import { describe, expect, it } from "vitest";
import { createEngine, type Engine } from "../../server/engine";
import type { Loaded, Saver } from "../../server/store";
import { noticeCleared, noticeEnded } from "../../shared/game/notices";
import { pastSchema, savedStateSchema, viewSchema, type Action, type Game, type RunningAgent, type SavedState, type View } from "../../shared/schema";
import { testCatalog as cat } from "../helpers/catalog";
import { atFar, farCatalog } from "../helpers/far";
import { MIN, atSea, event, game } from "../helpers/game";

const s = (n: number) => n * 1000;
const T0 = Date.parse("2026-12-24T12:00:00+09:00");
const fresh: Loaded = { state: null, problem: null, readOnly: false };
const withGame = (g: Game, over: Partial<SavedState> = {}): Loaded =>
  ({ state: { version: 5, game: g, codex: [], tales: {}, captains: [], clock: { at: T0, agents: {}, titles: {} }, notices: [], ...over }, problem: null, readOnly: false });

function setup(o: { loaded?: Loaded; at?: number; cat?: typeof cat } = {}) {
  let now = T0 + s(o.at ?? 0);
  let timers: { due: number; fn: () => void }[] = [];
  const saved: SavedState[] = [];
  const saver: Saver = { save: (x) => { saved.push(x); }, flush: async () => {}, handOver: async () => true };
  const engine: Engine = createEngine(o.loaded ?? fresh, {
    saver, cat: o.cat ?? cat, now: () => now, seed: () => 11,
    setTimer: (fn, ms) => {
      const t = { due: now + ms, fn };
      timers.push(t);
      return () => { timers = timers.filter((x) => x !== t); };
    },
  });
  const seen: View[] = [];
  const act = (a: Action) => engine.act(a, engine.view().revision);
  return {
    engine, saved, seen, act,
    start: (agentId: string, x: { turnId?: string | null; title?: string | null; child?: boolean } = {}) =>
      engine.turnStarted({ agentId, turnId: x.turnId ?? null, title: x.title === undefined ? `${agentId}의 일` : x.title, workspaceId: "w", child: x.child ?? false }),
    /** 첫 이웃 항구로 떠난다. */
    depart() {
      const to = engine.view().port?.departs[0].to;
      if (to === undefined) throw new Error("정박이 아니다");
      expect(act({ type: "depart", to }).ok).toBe(true);
    },
    sailed: () => engine.view().sea?.sailedMs,
    dues: () => timers.map((t) => t.due - now),
    /** 시간을 흘리며 때가 된 타이머를 부른다. */
    run(sec: number) {
      const end = now + s(sec);
      for (;;) {
        const next = timers.filter((t) => t.due <= end).sort((a, b) => a.due - b.due)[0];
        if (!next) break;
        timers = timers.filter((t) => t !== next);
        now = Math.max(now, next.due);
        next.fn();
      }
      now = end;
    },
    /** 컴퓨터가 잠든 것처럼 타이머를 부르지 않고 시각만 옮긴다. */
    sleep(sec: number) { now += s(sec); },
    watch: () => engine.subscribe(({ view }) => seen.push(viewSchema.parse(view))),
  };
}
const running = (agentId: string, startedSec: number, o: Partial<RunningAgent> = {}): RunningAgent =>
  ({ agentId, turnId: null, startedAt: T0 + s(startedSec), title: null, workspaceId: "w", child: false, pending: [], ...o });

it("알림 줄: 같은 에이전트는 하나, 최근 것이 앞", () => {
  const n = noticeEnded(noticeEnded(noticeEnded([], "A", 1), "B", 2), "A", 3);
  expect(n).toEqual([{ agentId: "A", at: 3 }, { agentId: "B", at: 2 }]);
  expect(noticeCleared(n, "A")).toEqual([{ agentId: "B", at: 2 }]);
  expect(noticeCleared(n, "X")).toBe(n);
});

describe("처음부터 끝까지", () => {
  it("처음이면 새 게임이 있고, 일한 만큼 나아가 항구에 들어간다", () => {
    const g = setup();
    expect(g.engine.view()).toMatchObject({ revision: 0, money: 120, blowing: false, port: { offers: [{}, {}], canHear: true } });
    g.start("A");
    g.depart();
    expect(g.engine.view()).toMatchObject({ blowing: true, port: null, sea: { sailedMs: 0, arrived: false } });
    g.run(599);
    expect(g.sailed()).toBe(s(599));
    expect(g.act({ type: "enter" }).ok).toBe(false);
    g.run(1);
    expect(g.engine.view().sea?.arrived).toBe(true);
    const r = g.act({ type: "enter" });
    expect(r).toMatchObject({ ok: true, view: { sea: null, arrivals: 1 } });
    expect(savedStateSchema.parse(g.saved.at(-1)).game.arrivals).toBe(1);
  });
  it("정박 중에 일하면 순풍이 모이고 떠날 때 쓴다", () => {
    const g = setup();
    g.start("A");
    g.run(180);
    expect(g.engine.view()).toMatchObject({ hasTailwind: true, tailwindMs: 3 * MIN });
    g.depart();
    expect(g.engine.view()).toMatchObject({ tailwindMs: 0, sea: { sailedMs: 3 * MIN } });
  });
  it("찾은 것은 도감에도 남는다", () => {
    const at = (rolls: number) => setup({ loaded: withGame(atSea({ sailedMs: 6 * MIN, events: [event({ state: "open" })] }, { rolls }), { codex: ["f7"] }) });
    let found = false;
    for (let i = 0; i < 40 && !found; i++) {
      const g = at(i);
      g.act({ type: "choose", event: 0, choice: 0 });
      const v = g.engine.view();
      if (v.found.length === 0) continue;
      found = true;
      expect(v.codex).toEqual(["f7", v.found[0]]);
      expect(g.saved.at(-1)?.codex).toEqual(v.codex);
    }
    expect(found).toBe(true);
  });
});

describe("번호", () => {
  it("같은 번호의 요청 둘은 한 번만 적용되고, 둘 다 새 상태를 받는다", () => {
    const g = setup({ loaded: withGame(game()) });
    const a: Action = { type: "buy", good: "salt", count: 1 };
    const one = g.engine.act(a, 0);
    const two = g.engine.act(a, 0);
    expect(one).toMatchObject({ ok: true, view: { revision: 1, goods: { salt: 1 } } });
    expect(two).toMatchObject({ ok: false, view: { revision: 1, goods: { salt: 1 } } });
  });
  it("같은 게임 번호의 행동 답과 승인 대기, 저장 경고는 화면을 만든 순서로 구분한다", () => {
    const g = setup({ loaded: withGame(atSea()) });
    g.start("A");
    const states: ReturnType<Engine["capture"]>[] = [];
    const off = g.engine.subscribe(s => states.push(s));
    const reply = g.act({ type: "enter" });
    g.engine.permissionAsked("A", "r");
    g.engine.saveResult(false);
    off();
    expect(reply).toMatchObject({ ok: false, view: { blowing: true } });
    expect(states[1].view).toMatchObject({ revision: reply.view.revision, blowing: false, notices: [{ kind: "asking" }] });
    expect(states[2].view.problem?.kind).toBe("unsaved");
    expect(states[0].order).toBeLessThan(reply.order);
    expect(reply.order).toBeLessThan(states[1].order);
    expect(states[1].order).toBeLessThan(states[2].order);
  });
  it("시간이 흐르거나 알림이 바뀌어도 번호는 그대로다", () => {
    const g = setup();
    g.start("A");
    g.depart();
    const n = g.engine.view().revision;
    g.run(200);
    g.engine.permissionAsked("A", "r");
    g.engine.turnEnded("A", null, "completed");
    g.engine.seen("A");
    g.engine.saveResult(false);
    expect(g.engine.view().revision).toBe(n);
  });
  it("안 되는 행동은 저장하지도 알리지도 않는다", () => {
    const g = setup();
    g.watch();
    expect(g.act({ type: "enter" }).ok).toBe(false);
    expect(g.saved).toHaveLength(0);
    expect(g.seen).toHaveLength(1);
  });
});

describe("타이머", () => {
  it("도착 1ms 전 훅이 밀리면 저장을 반복하지 않고 해제 후 도착한다", () => {
    const g = setup({ loaded: withGame(atSea({ sailedMs: 599999, events: [] })) });
    g.start("a");
    g.engine.boundHooks(T0);
    const before = g.saved.length;
    g.run(1);
    expect(g.saved.length - before).toBeLessThanOrEqual(1);
    expect(g.sailed()).toBe(599999);
    g.engine.boundHooks();
    g.run(1);
    expect(g.engine.view().sea?.arrived).toBe(true);
  });
  it("일하는 에이전트가 있을 때만 있고, 30초마다 알리고 저장한다", () => {
    const g = setup({ loaded: withGame(atSea()) });
    g.engine.reconcile([]);
    expect(g.dues()).toEqual([]);
    g.start("A");
    g.start("B");
    expect(g.dues()).toEqual([s(30)]);
    g.watch();
    const n = g.saved.length;
    g.run(90);
    expect(g.seen).toHaveLength(4);
    expect(g.saved.length - n).toBe(3);
    g.engine.turnEnded("A", null, "completed");
    expect(g.dues()).toHaveLength(1);
    g.engine.turnEnded("B", null, "completed");
    expect(g.dues()).toEqual([]);
  });
  it("사건 자리와 도착에 꼭 맞춰 깨어난다", () => {
    const g = setup({ loaded: withGame(atSea({ events: [event({ atMs: 100_500 })] })) });
    g.start("A");
    g.run(90);
    expect(g.dues()).toEqual([10_500]);
    g.watch();
    expect(g.engine.view().sea?.events).toEqual([]);
    g.run(10.5);
    expect(g.seen.at(-1)?.sea).toMatchObject({ sailedMs: 100_500, events: [{ id: "h1", state: "open" }] });
    g.run(499);
    expect(g.dues()).toEqual([500]);
    g.run(0.5);
    expect(g.seen.at(-1)?.sea?.arrived).toBe(true);
  });
  it("일이 없으면 나아가지 않는다", () => {
    const g = setup();
    g.depart();
    g.run(600);
    expect(g.engine.view()).toMatchObject({ blowing: false, sea: { sailedMs: 0 } });
  });
  it("중간에 연결해도 지금까지 간 만큼 보이고, 끊으면 더 받지 않는다", () => {
    const g = setup();
    g.start("A");
    g.depart();
    g.run(15);
    const off = g.watch();
    expect(g.seen[0].sea?.sailedMs).toBe(s(15));
    off();
    g.run(60);
    expect(g.seen).toHaveLength(1);
  });
  it("화면 없이 진행한 시간과 알림, 저장 실패도 첫 구독에 함께 온다", () => {
    const g = setup();
    g.depart();
    g.start("A");
    g.run(25);
    g.engine.permissionAsked("A", "id");
    g.engine.saveResult(false);
    expect(g.saved.at(-1)!.clock.agents.A.pending).toEqual(["id"]);
    const off = g.watch();
    expect(g.seen).toMatchObject([{ blowing: false, sea: { sailedMs: s(25) }, notices: [{ kind: "asking", agentId: "A" }], problem: { kind: "unsaved" } }]);
    off();
    g.engine.saveResult(true);
    g.engine.permissionAnswered("A", "id");
    g.watch();
    expect(g.seen.at(-1)).toMatchObject({ blowing: true, notices: [], problem: null });
  });
  it("한 구독자가 터져도 나머지는 받는다", () => {
    const g = setup();
    g.engine.subscribe(() => { throw new Error("터짐"); });
    g.watch();
    g.start("A");
    expect(g.seen).toHaveLength(2);
  });
});

describe("승인과 끝난 알림", () => {
  const sailing = (o: { child?: boolean } = {}) => {
    const g = setup();
    g.start("A", { title: "결제 오류 수정", ...o });
    g.depart();
    g.run(10);
    return g;
  };
  it("승인을 기다리면 멈추고 알린다", () => {
    const g = sailing();
    g.engine.permissionAsked("A", "r1");
    expect(g.engine.view()).toMatchObject({ blowing: false, notices: [{ agentId: "A", title: "결제 오류 수정", kind: "asking" }] });
    expect(g.engine.busy()).toBe(true);
    expect(g.dues()).toEqual([]);
    g.run(50);
    g.engine.permissionAnswered("A", "r1");
    expect(g.engine.view()).toMatchObject({ blowing: true, notices: [], sea: { sailedMs: s(10) } });
  });
  it("항구로 떠나든 섬을 찾아 떠나든 지난 알림은 지운다", () => {
    for (const a of [{ type: "depart", to: "z2" }, { type: "explore", cell: [5, 3] }] as Action[]) {
      const g = setup({ loaded: withGame(atFar("z1"), { notices: [{ agentId: "A", at: T0 }] }), cat: farCatalog });
      expect(g.engine.view().notices).toHaveLength(1); expect(g.act(a).ok).toBe(true); expect(g.engine.view().notices).toEqual([]);
    }
  });
  it("하위 에이전트의 승인도 알린다", () => {
    const g = sailing({ child: true });
    g.engine.permissionAsked("A", "r1");
    expect(g.engine.view().notices).toMatchObject([{ kind: "asking" }]);
  });
  it("함께 민 에이전트가 끝나거나 실패하면 알리고, 보면 사라진다", () => {
    for (const how of ["completed", "failed"] as const) {
      const g = sailing();
      g.engine.turnEnded("A", null, how);
      expect(g.engine.view().notices).toEqual([{ agentId: "A", title: "결제 오류 수정", kind: "done" }]);
      g.engine.seen("A");
      expect(g.engine.view().notices).toEqual([]);
      const n = g.saved.length;
      g.engine.seen("A");
      expect(g.saved).toHaveLength(n);
    }
  });
  it("승인이 먼저, 끝난 것은 최근 순", () => {
    const g = sailing();
    g.start("B"); g.start("C");
    g.run(5);
    g.engine.turnEnded("A", null, "completed");
    g.run(1);
    g.engine.turnEnded("B", null, "completed");
    g.engine.permissionAsked("C", "r");
    expect(g.engine.view().notices.map((n) => [n.agentId, n.kind])).toEqual([["C", "asking"], ["B", "done"], ["A", "done"]]);
  });
  it("하위 에이전트, 취소, 배를 밀지 않은 것은 알리지 않는다", () => {
    const child = sailing({ child: true });
    child.engine.turnEnded("A", null, "completed");
    expect(child.engine.view().notices).toEqual([]);
    const canceled = sailing();
    canceled.engine.turnEnded("A", null, "canceled");
    expect(canceled.engine.view().notices).toEqual([]);
    const docked = setup();
    docked.start("A");
    docked.run(10);
    docked.engine.turnEnded("A", null, "completed");
    expect(docked.engine.view().notices).toEqual([]);
  });
  it("다시 시작하거나 새로 떠나면 사라진다", () => {
    const g = sailing();
    g.engine.turnEnded("A", null, "completed");
    g.start("A");
    expect(g.engine.view().notices).toEqual([]);
    g.run(590);
    g.engine.turnEnded("A", null, "completed");
    expect(g.engine.view().notices).toHaveLength(1);
    g.act({ type: "enter" });
    expect(g.engine.view().notices).toHaveLength(1);
    g.depart();
    expect(g.engine.view().notices).toEqual([]);
  });
});

describe("제목", () => {
  it("늦은 제목이 남은 항해 시간을 늘리지 않는다", () => {
    const g = setup({ loaded: withGame(atSea({ lengthMs: s(20), sailedMs: 0, events: [] })) });
    g.start("A", { title: null });
    const [due] = g.dues();
    g.run(4);
    g.engine.titled({ A: "제목" });
    expect(g.dues()).toEqual([due - s(4)]);
    g.run(16);
    expect(g.saved.at(-1)?.game.place).toMatchObject({ voyage: { sailedMs: s(20) } });
  });
  it("나중에 알게 된 제목을 쓰고, null은 지우지 않는다", () => {
    const g = setup();
    g.start("A", { title: null });
    g.engine.permissionAsked("A", "r");
    expect(g.engine.view().notices[0].title).toBeNull();
    g.watch();
    g.engine.titled({ A: "로그인 정리", 모르는: "무시해도 된다" });
    expect(g.seen.at(-1)?.notices[0].title).toBe("로그인 정리");
    const n = g.seen.length;
    g.engine.titled({ A: null });
    g.engine.titled({ A: "로그인 정리" });
    expect(g.seen).toHaveLength(n);
  });
  it("쓸 일이 없어진 제목은 저장 파일에 쌓이지 않는다", () => {
    const g = setup();
    for (let i = 0; i < 20; i++) { g.start(`x${i}`); g.run(5); g.engine.turnEnded(`x${i}`, null, "completed"); }
    g.start("A");
    expect(Object.keys(g.saved.at(-1)!.clock.titles)).toEqual(["A"]);
  });
  it("배를 민 에이전트의 제목은 끝난 뒤에도 남는다", () => {
    const g = setup();
    g.start("A");
    g.depart();
    g.run(10);
    g.engine.turnEnded("A", null, "completed");
    expect(g.saved.at(-1)?.clock.titles).toEqual({ A: "A의 일" });
  });
});

describe("다시 시작", () => {
  /** A(t1)가 돌던 10초에 저장된 상태. */
  const loaded = (): Loaded => {
    const g = setup();
    g.start("A", { turnId: "t1" });
    g.depart();
    g.run(10);
    g.engine.dispose();
    expect(g.dues()).toEqual([]);
    return { state: savedStateSchema.parse(JSON.parse(JSON.stringify(g.saved.at(-1)))), problem: null, readOnly: false };
  };
  it("맞춰 보기 전에는 시간을 세지 않는다", () => {
    const g = setup({ loaded: loaded(), at: 610 });
    g.run(60);
    expect(g.dues()).toEqual([]);
    expect(g.engine.view()).toMatchObject({ blowing: false, sea: { sailedMs: s(10) } });
  });
  it("사라졌으면 늘지 않는다", () => {
    const g = setup({ loaded: loaded(), at: 610 });
    g.engine.reconcile([]);
    expect(g.engine.busy()).toBe(false);
    expect(g.sailed()).toBe(s(10));
    expect(g.dues()).toEqual([]);
  });
  it("같은 턴이 돌고 있으면 끊긴 동안도 항해에 들어간다", () => {
    const g = setup({ loaded: loaded(), at: 70 });
    g.engine.reconcile([running("A", 0, { turnId: "t1" })]);
    expect(g.engine.view()).toMatchObject({ blowing: true, sea: { sailedMs: s(70) } });
    expect(g.dues()).toHaveLength(1);
  });
  it("세 시간어치가 한꺼번에 들어와도 항해 하나와 순풍 20분까지다", () => {
    const g = setup({ loaded: loaded(), at: 3 * 3600 });
    g.engine.reconcile([running("A", 0, { turnId: "t1" })]);
    expect(g.engine.view()).toMatchObject({ arrivals: 0, tailwindMs: 20 * MIN, sea: { arrived: true } });
  });
  it("맞추기 전에 끄면 저장한 시각이 그대로 남는다", () => {
    const first = loaded();
    const g = setup({ loaded: first, at: 610 });
    g.engine.dispose();
    expect(g.saved.at(-1)?.clock ?? first.state!.clock).toEqual(first.state!.clock);
  });
  it("맞추기 전에 온 훅은 저장한 시계를 건드리지 않는다", () => {
    const g = setup({ loaded: loaded(), at: 60 });
    g.start("B"); g.engine.permissionAsked("A", "r"); g.engine.permissionAnswered("A", "r"); g.engine.turnEnded("X", null, "completed");
    expect(g.sailed()).toBe(s(10));
    g.run(5);
    g.engine.reconcile([running("B", 60)]);
    expect(g.sailed()).toBe(s(15));
    expect(g.dues()).toHaveLength(1);
  });
  it("끈 뒤에 늦게 온 일은 저장도 타이머도 만들지 않는다", () => {
    const g = setup();
    g.start("A"); g.run(5);
    g.engine.dispose();
    const n = g.saved.length;
    g.start("B"); g.engine.turnEnded("A", null, "completed"); g.engine.reconcile([running("A", 0)]); g.engine.titled({ A: "새 제목" }); g.engine.seen("A");
    expect(g.act({ type: "errand" }).ok).toBe(false);
    expect(g.saved).toHaveLength(n);
    expect(g.dues()).toEqual([]);
  });
  it("잠들었다 깨서 맞추기가 먼저 와도 늘지 않는다", () => {
    const g = setup();
    g.engine.reconcile([]);
    g.start("A", { turnId: "t1" });
    g.depart();
    g.run(10);
    g.engine.view(); // 잠들기 전까지 간 10초가 상태에 들어간다
    g.sleep(600);
    g.engine.reconcile([running("A", 0, { turnId: "t1" })]);
    expect(g.sailed()).toBe(s(10));
    g.run(20);
    expect(g.sailed()).toBe(s(30));
  });
});

describe("문제", () => {
  it("저장이 안 되면 알리고, 되면 원래대로. 그러느라 다시 저장하지 않는다", () => {
    const broken = { kind: "broken" as const, path: "/어디/voyage.broken-1.json" };
    const g = setup({ loaded: { state: null, problem: broken, readOnly: false } });
    g.watch();
    expect(g.seen[0].problem).toEqual(broken);
    g.engine.saveResult(false);
    expect(g.seen.at(-1)?.problem).toEqual({ kind: "unsaved" });
    const n = g.seen.length;
    g.engine.saveResult(false);
    expect(g.seen).toHaveLength(n);
    g.engine.saveResult(true);
    expect(g.seen.at(-1)?.problem).toEqual(broken);
    expect(g.saved).toEqual([]);
  });
  it("읽기 전용이면 아무 행동도 안 되고 저장하지 않는다", () => {
    const g = setup({ loaded: { state: null, problem: { kind: "newer" }, readOnly: true } });
    g.start("A");
    expect(g.act({ type: "errand" })).toMatchObject({ ok: false, view: { errand: null, problem: { kind: "newer" }, readOnly: true } });
    expect(viewSchema.safeParse(g.engine.view()).success).toBe(true); expect(setup().engine.view()).not.toHaveProperty("readOnly");
    g.run(60);
    g.engine.turnEnded("A", null, "completed");
    g.engine.dispose();
    expect(g.saved).toEqual([]);
  });
});

it("지난 선장들과 들은 사연은 행동하고 꺼도 그대로 저장된다", () => {
  const past = pastSchema.parse({ n: 1, name: "보라", dream: "trade", done: { choice: 2 }, since: null, until: T0, arrivals: 80, start: "p1", tone: 3, look: { ship: "trade", sail: "sail-big", dye: null, grade: 3 }, crew: [{ id: "star", sailed: 30, tale: 4 }], heir: "star", found: ["f1"], names: [], best: 12_000, grown: ["p2"], beaten: ["red"], fought: null });
  const g = setup({ loaded: withGame(game(), { tales: { star: 4, gull: 1 }, captains: [past] }) });
  g.depart(); g.engine.dispose();
  expect(g.saved.length).toBeGreaterThanOrEqual(2);
  for (const x of g.saved) expect(savedStateSchema.parse(JSON.parse(JSON.stringify(x)))).toMatchObject({ version: 5, tales: { star: 4, gull: 1 }, captains: [past] });
});
