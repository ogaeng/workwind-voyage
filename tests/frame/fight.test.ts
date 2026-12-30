// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env, Scene } from "../../frame/app";
import { repaint, setSaver } from "../../frame/draw/screen";
import { fogHorizon } from "../../frame/draw/sea";
import { fightScene } from "../../frame/scenes/fight";
import { SKILL_TEXT } from "../../shared/content/crew";
import { CATALOG, LINES } from "../../shared/content/index";
import { strike } from "../../shared/game/fight";
import type { Action, Fight, FoeId, View } from "../../shared/schema";
import { T } from "../../shared/text";
import { atSea } from "../helpers/game";
import { seaView } from "../helpers/view";
import { testEnv } from "./env";

let sent: Action[]; let el: HTMLElement; let scene: Scene; let env: Env;
beforeEach(() => {
  vi.useFakeTimers(); sent = [];
  env = testEnv({ act: (a) => { sent.push(a); return true; } });
  scene = fightScene()(env); el = scene.el; document.body.replaceChildren(el);
});
afterEach(() => { scene.destroy(); vi.useRealTimers(); });

const side = { hull: 7, sail: 4, crew: 5 };
const fight = (o: Partial<Fight> = {}): Fight => ({ foe: "gunner", event: 0, me: { hull: 8, sail: 4, crew: 4 }, them: side, range: 1, wind: 0, turn: 0, mends: 2, aids: [], mine: null, last: null, shown: "heavy", next: "heavy", hits: null, end: null, ...o });
const view = (f: Partial<Fight> = {}, o: Partial<View> = {}): View => seaView(o, { fight: fight(f) });
const show = (v: View, online = true) => scene.update(v, online);
const vis = (e: Element) => !e.closest("[hidden]");
const q = (sel: string) => [...el.querySelectorAll<HTMLButtonElement>(sel)].filter(vis);
const move = (m: string) => q(`button[data-move="${m}"]`)[0];
const text = () => q(".body, .hud").map((e) => e.textContent).join(" ");
function said(e: Element): string {
  const copy = e.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  return copy.textContent!.replace(/\s+/g, " ");
}
const foe = (id: FoeId) => CATALOG.foes.find((f) => f.id === id)!;
const past = (o: Partial<View> = {}): Partial<View> => ({ log: [{ k: "fight", foe: "raider", end: "win", n: 0, at: 1 }], ...o });

describe("고르는 중", () => {
  it("상대의 이름과 두 배의 형편, 몇 수째인지, 거리와 바람이 글자로 보인다", () => {
    show(view({ turn: 2, wind: 1 }, past()));
    expect(q(".hud")[0].textContent).toContain("포격선"); expect(q(".hud")[0].textContent).toContain(T.fight.turn(3, 8));
    const [me, them] = q("[data-side]").map((e) => e.textContent!.replace(/\s+/g, " "));
    for (const s of ["선체 8", "돛 4", "선원 4"]) expect(me).toContain(s);
    for (const s of ["선체 7", "돛 4", "선원 5"]) expect(them).toContain(s);
    expect(q(".hud .place")[0].textContent).toBe("거리 중간 · 바람 우리 편");
  });
  it("상대가 할 것처럼 보이는 행동을 갑판장이 알린다", () => {
    show(view({ turn: 1, mine: "iron", last: "iron" }, past())); expect(text()).toContain(foe("gunner").tell.heavy); expect(text()).toContain(T.fight.foeMove.heavy);
  });
  it("귀띔이 있는 수에는 그 귀띔이 다음 수의 이야기 자리를 쓴다. 속임수의 낌새는 귀띔이 있어도 빠지지 않는다", () => {
    show(view()); expect(text()).toContain(T.fight.foeMove.heavy); expect(text()).toContain(LINES.fight); expect(text()).not.toContain(foe("gunner").tell.heavy); expect(q(".lead")).toHaveLength(0);
    show(view({ foe: "ghost", shown: "brace", next: "brace" })); expect(text()).toContain(LINES.fight); expect(text()).toContain(foe("ghost").hint); expect(q(".lead")).toHaveLength(1);
  });
  it("속임수를 쓰는 상대가 막기로 보이면, 정말 막기든 아니든 같은 낌새를 알린다", () => {
    show(view({ foe: "ghost", shown: "brace", next: "heavy" })); const a = text(); expect(a).toContain(foe("ghost").hint);
    show(view({ foe: "ghost", shown: "brace", next: "brace" })); expect(text()).toBe(a);
    show(view({ foe: "gunner", shown: "brace", next: "brace" })); expect(text()).not.toContain(foe("gunner").hint);
  });
  it("단추마다 준 것과 받을 것의 예상이 붙는다", () => {
    const v = view(); show(v);
    const g = v.sea!.fight!.guess.iron!, iron = move("iron");
    expect(iron.textContent).toContain(T.fight.move.iron);
    expect(said(iron)).toContain(`상대 선체 −${g.them.hull}`);
    expect(said(iron)).toContain(`우리 선체 −${g.me.hull}`);
    expect([...iron.querySelectorAll('.mark span[aria-hidden="true"]')].map((e) => e.textContent)).toEqual([`−${g.them.hull}`, `−${g.me.hull}`]);
    expect(move("mend").textContent).toContain(T.fight.mends(2));
    expect(v.sea!.fight!.guess.dodge!.me.hull).toBeLessThan(g.me.hull); // 피하면 덜 맞는 것이 단추에서도 보인다
    expect(said(move("dodge"))).toContain(`우리 선체 −${v.sea!.fight!.guess.dodge!.me.hull}`);
  });
  it("두 배의 형편은 글 상자에서 자리를 차지하지 않고, 맡기기는 행동과 같은 판에 놓인다", () => {
    show(view()); expect(q(".body [data-side]")).toHaveLength(0); expect(q(".sides [data-side]")).toHaveLength(2);
    expect(q(".moves > button")).toHaveLength(9);
    expect(q(".sides")[0].compareDocumentPosition(q(".body")[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(); // 화면을 읽는 기기에는 형편이 행동보다 먼저 들린다
  });
  it("형편과 단추에 저마다의 그림이 붙는다", () => {
    const pics = (sel: string) => q(`${sel} .ico`).map((e) => e.dataset.icon);
    show(view()); expect(pics('[data-side="me"]')).toEqual(["heart", "sail", "crew"]);
    expect(pics('button[data-move="chain"]')[0]).toBe("sail"); show(view({ range: 2 })); expect(pics('button[data-move="grape"]')[0]).toBe("crew");
  });
  it("글 상자와 형편 칸에 덮이는 만큼 수평선이 올라가 배가 가려지지 않는다", () => {
    expect(fogHorizon(400, 0)).toBe(240);
    for (const low of [0, 90, 200, 300]) expect(400 - fogHorizon(400, low)).toBeGreaterThanOrEqual(low + 50);
    expect(fogHorizon(100, 95)).toBe(20); // 하늘은 조금이라도 남긴다
  });
  it("못 하는 행동은 막고 까닭을 적는다", () => {
    show(view()); expect(move("grape").disabled).toBe(true); expect(move("grape").textContent).toContain(T.fight.why.near); expect(move("board").textContent).toContain(T.fight.why.near);
    show(view({ range: 0 })); expect(move("chain").textContent).toContain(T.fight.why.far); expect(move("open").textContent).toContain(T.fight.why.farthest);
    show(view({ range: 2 })); expect(move("close").textContent).toContain(T.fight.why.nearest);
    show(view({ mends: 0 })); expect(move("mend").textContent).toContain(T.fight.why.mends);
    show(view({ me: { hull: 8, sail: 0, crew: 4 } })); expect(move("close").textContent).toContain(T.fight.why.sail); expect(move("open").disabled).toBe(true);
  });
  it("방금 한 행동에는 이어서 하면 약하다고 붙는다", () => {
    show(view()); expect(text()).not.toContain(T.fight.again.half);
    show(view({ mine: "iron", last: "iron", turn: 1 })); expect(move("iron").textContent).toContain(T.fight.again.half); expect(move("dodge").textContent).not.toContain(T.fight.again.dodge);
    show(view({ mine: "dodge", last: "iron", turn: 1 })); expect(move("dodge").textContent).toContain(T.fight.again.dodge);
    show(view({ mine: "mend", last: "iron", turn: 1 })); expect(move("mend").textContent).not.toContain(T.fight.again.half); // 고치기는 약해지지 않는다
  });
  it("방금 한 수에서 잃은 것이 양쪽에 보인다", () => {
    show(view({ turn: 1, mine: "iron", last: "chain", hits: { me: { hull: 0, sail: 2, crew: 0 }, them: { hull: 2, sail: 0, crew: 0 } } }, past()));
    expect(q('[data-side="me"] em').map((e) => e.textContent)).toEqual(["", " −2", ""]);
    expect(q('[data-side="them"] em').map((e) => e.textContent)).toEqual([" −2", "", ""]);
    expect(text()).toContain(T.fight.did(T.fight.move.iron, T.fight.foeMove.chain));
  });
  it("새 수의 실제 양수 피해만 선체, 돛, 선원 차례대로 띄우고 같은 수나 절전 중에는 다시 띄우지 않는다", () => {
    const canvas = el.querySelector("canvas")!;
    Object.defineProperty(canvas, "clientWidth", { value: 360 });
    const fillText = vi.fn(), ignore = () => {};
    const get = vi.spyOn(canvas, "getContext").mockReturnValue({ canvas, fillText, strokeText: ignore, fillRect: ignore, save: ignore, restore: ignore } as unknown as CanvasRenderingContext2D);
    const now = vi.spyOn(performance, "now");
    let t = performance.now();
    const frames = (n: number) => {
      for (let i = 0; i < n; i++) { now.mockReturnValue(t += 100); repaint(); }
    };
    try {
      show(view()); frames(1); expect(fillText).not.toHaveBeenCalled();
      const after = view({ turn: 1, mine: "iron", last: "chain", hits: { them: { hull: 2, sail: 1, crew: 3 }, me: { hull: 0, sail: 4, crew: 0 } } });
      show(after); frames(3); expect(fillText).not.toHaveBeenCalled();
      frames(1); expect(fillText.mock.calls.map(([text]) => text)).toEqual(["선체 −2", "돛 −1", "선원 −3", "돛 −4"]);
      frames(3); fillText.mockClear();
      show(after); frames(5); expect(fillText).not.toHaveBeenCalled();
      setSaver(true);
      show(view({ turn: 2, mine: "iron", last: "chain", hits: { them: { hull: 1, sail: 0, crew: 0 }, me: { hull: 0, sail: 2, crew: 0 } } }));
      setSaver(false); frames(5); expect(fillText).not.toHaveBeenCalled();
    } finally {
      setSaver(false);
      now.mockRestore();
      get.mockRestore();
    }
  });
  it("부선장이 재주를 쓰지 않는다는 말은 쓸 재주가 있을 때만 한다", () => {
    const note = () => one("mate").textContent; const one = (act: string) => q(`button[data-act="${act}"]`)[0];
    show(view({ turn: 2, mine: "iron", last: "iron" })); expect(note()).toContain(T.fight.mateNote); expect(text()).toContain(LINES.mateAlone);
    show(view({ turn: 2, mine: "iron", last: "iron", aids: ["aim"] })); expect(note()).toContain(T.fight.mateBare); expect(text()).toContain(LINES.mate);
  });
  it("첫 전투에는 하는 법을 한 수에 한 줄씩 알려 준다", () => {
    const tips = [LINES.fight, LINES.again, LINES.mateAlone];
    for (let turn = 0; turn < 5; turn++) {
      show(view(turn === 0 ? {} : { turn, mine: "iron", last: "iron" }));
      tips.forEach((s, i) => (i === turn ? expect(text(), `${turn}수`).toContain(s) : expect(text(), `${turn}수`).not.toContain(s)));
    }
    show(view({ turn: 2, mine: "iron", last: "iron", end: "win" })); expect(text()).not.toContain(LINES.mateAlone);
    show(view({}, past())); expect(text()).not.toContain(LINES.fight); expect(text()).toContain(foe("gunner").meet);
  });
});

describe("누르기", () => {
  it("고르면 그 행동이 가고, 맡기면 부선장이 싸운다", () => {
    show(view()); move("iron").click(); expect(sent).toEqual([{ type: "fight", move: "iron" }]);
    vi.advanceTimersByTime(1000); q('button[data-act="mate"]')[0].click(); expect(sent[1]).toEqual({ type: "mate" });
  });
  it("답이 바로 와도, 빠르게 두 번 누르면 한 수만 간다", () => {
    show(view()); move("iron").click(); show(view({ turn: 1, mine: "iron", last: "iron" })); move("iron").click(); expect(sent).toHaveLength(1);
    vi.advanceTimersByTime(700); move("iron").click(); expect(sent).toHaveLength(2);
  });
  it("언어 교체는 같은 전투의 중복 누르기 제한을 풀지 않는다", () => {
    show(view());
    move("iron").click();
    const v = view({ turn: 1, mine: "iron", last: "iron" });
    show(v);
    Object.assign(env, { copyRevision: env.copyRevision + 1 });
    scene.refresh?.(v, true);
    show(v);
    move("iron").click();
    expect(sent).toEqual([{ type: "fight", move: "iron" }]);
    vi.advanceTimersByTime(500);
    move("iron").click();
    expect(sent).toHaveLength(2);
  });
  it("그림이 하나도 없어도 끝까지 싸울 수 있다", () => {
    let f = fight();
    const r = () => 0.5;
    for (let i = 0; i < 9 && f.end === null; i++) {
      show(seaView({}, { fight: f }));
      const can = q("button[data-move]").filter((b) => !b.disabled);
      expect(can.map((b) => b.dataset.move)).toEqual(expect.arrayContaining(["iron", "dodge"]));
      move("iron").click(); vi.advanceTimersByTime(1000);
      const a = sent.at(-1)!; if (a.type !== "fight") throw new Error("전투가 아니다");
      f = strike(f, a.move, atSea(), r);
    }
    expect(f.end).not.toBeNull(); show(seaView({}, { fight: f }));
    q('button[data-act="fightSeen"]')[0].click(); expect(sent.at(-1)).toEqual({ type: "fightSeen" });
  });
  it("끊기면 모두 막힌다", () => { show(view(), false); expect(q("button").every((b) => b.disabled)).toBe(true); });
});

describe("고치기 단추", () => {
  const mend = (hull: number, sail: number) => { show(view({ me: { hull, sail, crew: 4 }, shown: "brace", next: "brace" })); return said(move("mend")); };
  it("선체와 돛 가운데 무엇이 얼마나 나아지는지 적는다", () => {
    expect(mend(5, 4)).toContain("선체 +3");
    expect(move("mend").querySelector('.mark span[aria-hidden="true"]')!.textContent).toBe("+3");
    expect(mend(3, 1)).toContain("돛 +2"); expect(mend(3, 1)).not.toContain("선체 +3");
    expect(mend(10, 4)).toContain(T.fight.mendNone);
  });
});

describe("상태가 새로 와도", () => {
  it("단추와 초점이 그대로다", () => {
    show(view()); const b = move("iron"); b.focus(); show(view({ turn: 1, mine: "iron", last: "iron" }));
    expect(move("iron")).toBe(b); expect(document.activeElement).toBe(b);
  });
  it("누른 단추가 막히면 초점은 할 수 있는 행동으로 간다", () => {
    show(view({ mends: 1 })); move("mend").focus(); show(view({ mends: 0, turn: 1, mine: "mend", last: "iron" }));
    expect((document.activeElement as HTMLButtonElement).dataset.move).toBe("iron");
  });
  it("끊긴 동안에는 초점을 옮기지 않는다", () => { show(view()); const b = move("chain"); b.focus(); show(view(), false); show(view()); expect([b, document.body]).toContain(document.activeElement); });
  it("끝나면 초점은 계속 가기로 간다", () => {
    show(view()); move("iron").focus(); show(view({ end: "win", turn: 1 })); expect((document.activeElement as HTMLElement).dataset.act).toBe("fightSeen");
  });
  it("같은 결과의 보상, 읽기용 이름과 계속 가기 글을 바꾸되 스크롤과 초점은 남긴다", () => {
    const v = view({ end: "win", turn: 2 }, { log: [{ k: "fight", foe: "gunner", end: "win", n: 0, at: 1, got: { money: 130 } }] });
    show(v);
    const go = q('button[data-act="fightSeen"]')[0], body = q(".body")[0];
    go.focus();
    body.scrollTop = 45;
    const copy = env.copy;
    Object.assign(env, { copy: {
      ...copy, locale: "en", T: {
        ...copy.T,
        fight: { ...copy.T.fight, end: { ...copy.T.fight.end, win: "[win]" }, go: "[next]", side: { ...copy.T.fight.side, hull: "[hull]" } },
        sea: { ...copy.T.sea, got: { ...copy.T.sea.got, money: (n: number) => `[${n}]` } },
      },
    } });
    Object.assign(env, { copyRevision: env.copyRevision + 1 });
    scene.refresh?.(v, true);
    show(v);
    expect(q('button[data-act="fightSeen"]')[0]).toBe(go);
    expect(go.textContent).toBe("[next]");
    expect(text()).toContain("[win]");
    expect(text()).toContain("[130]");
    expect(q(".sides")[0].textContent).toContain("[hull]");
    expect(document.activeElement).toBe(go);
    expect(body.scrollTop).toBe(45);
    expect(sent).toEqual([]);
  });
});

describe("끝난 뒤", () => {
  const ended = (end: "win" | "lose" | "part", got: object = {}, f: Partial<Fight> = {}, o: Partial<View> = {}) =>
    view({ end, turn: 4, ...f }, { log: [{ k: "fight", foe: f.foe ?? "gunner", end, n: 0, at: 1, got }], ...o });
  it.each(["win", "lose", "part"] as const)("%s: 상대의 말과 [계속 가기]만 있고 행동은 없다", (end) => {
    show(ended(end, end === "lose" ? { lost: 1 } : {})); expect(text()).toContain(foe("gunner")[end]); expect(text()).toContain(T.fight.end[end]);
    expect(q("button[data-move]")).toHaveLength(0); expect(q('button[data-act="mate"]')).toHaveLength(0); expect(q("button").map((b) => b.dataset.act)).toEqual(["fightSeen"]);
  });
  it("얻고 잃은 것이 줄로 나온다", () => {
    show(ended("win", { money: 130, goods: { good: "salt", n: 2, of: 2 } })); expect(text()).toContain("+130G"); expect(text()).toContain("소금");
    show(ended("lose", { hurt: 3, lost: 2 })); expect(text()).toContain(T.sea.got.hurt(3)); expect(text()).toContain(T.sea.got.lost(2));
  });
  it("짐 없이 졌으면 짐을 빼앗겼다고 하지 않는다", () => {
    show(ended("lose", { hurt: 3 })); expect(text()).toContain(foe("gunner").bare); expect(text()).not.toContain(foe("gunner").lose);
    show(ended("lose", { hurt: 3, lost: 1 })); expect(text()).toContain(foe("gunner").lose); expect(text()).not.toContain(foe("gunner").bare);
  });
  it("붉은 포를 얻으면 어디서 다는지 알려 준다", () => {
    show(ended("win", { money: 300, part: "gun-red" }, { foe: "red" })); expect(text()).toContain(T.sea.part("붉은 포")); expect(text()).toContain(LINES.redCannon);
  });
  it("현상금을 받으면 그 돈과 의뢰한 사람의 말이 나온다", () => {
    const job = CATALOG.jobs.find((j) => j.kind === "hunt")!;
    const v = ended("win", { money: 130 }, { foe: job.foe! }); show({ ...v, log: [...v.log, { k: "job", text: job.id, to: "p2", pay: 260, n: 0, at: 1 }] });
    for (const s of [T.port.bounty(260), "+130G", job.thanks]) expect(text()).toContain(s);
    show(ended("win", { money: 130 })); expect(text()).not.toContain("현상금");
  });
  it("현상금 걸린 배를 놓치면 의뢰가 남았다고 알린다", () => {
    const hunt = { id: "j1", text: "h1", kind: "hunt" as const, foe: "gunner" as const, from: "p1", to: "p2", good: null, count: 0, cells: 0, pay: 260, gift: null };
    show(ended("part", {}, {}, { jobs: [hunt] })); expect(text()).toContain(LINES.fled);
    show(ended("part", {}, {}, { jobs: [{ ...hunt, foe: "ghost" }] })); expect(text()).not.toContain(LINES.fled);
    show(ended("part")); expect(text()).not.toContain(LINES.fled);
  });
});

describe("선원의 재주", () => {
  const crew: View["crew"] = [{ id: "star", aboard: true, mood: 3, sailed: 0, tale: 0 }, { id: "ladle", aboard: true, mood: 0, sailed: 0, tale: 0 }, { id: "coin", aboard: false, mood: 3, sailed: 0, tale: 0 }];
  /** 탄 선원의 재주까지 고를 수 있는 전투 화면. */
  const aided = (f: Partial<Fight> = {}, o: Partial<View> = {}): View => {
    const v = view(f, { crew, ...o }), x = v.sea!.fight!, me = { hull: 2, sail: 0, crew: 0 }, them = { hull: 0, sail: 0, crew: 0 };
    return { ...v, sea: { ...v.sea!, fight: { ...x, can: [...x.can.filter((m) => m !== "tack"), "tack"], guess: { ...x.guess, tack: { me, them } } } } };
  };
  const aid = (m: string) => q(`button[data-aid="${m}"]`)[0], use = () => q('button[data-act="aid"]');
  it("탄 사람만 얼굴이 나오고, 재주를 못 쓰는 사람은 막힌다", () => {
    show(aided()); expect(q("button[data-aid]").map((b) => b.dataset.aid)).toEqual(["tack", "soup"]);
    expect(aid("tack").disabled).toBe(false); expect(aid("soup").disabled).toBe(true); expect(said(aid("tack"))).toBe("잔별 바람 낚기");
  });
  it("선원이 없으면 자리도 없다", () => { show(view()); expect(q(".aids")).toHaveLength(0); });
  it("누르면 무엇을 하는지 먼저 보이고, 쓰기를 눌러야 쓴다. 다시 누르면 접힌다", () => {
    show(aided()); expect(use()).toHaveLength(0); aid("tack").click(); expect(sent).toEqual([]);
    const card = said(q(".aid")[0]);
    for (const s of ["잔별 · 바람 낚기", SKILL_TEXT.tack, "우리 선체 −2"]) expect(card).toContain(s);
    expect(aid("tack").getAttribute("aria-expanded")).toBe("true"); aid("tack").click(); expect(use()).toHaveLength(0);
    aid("tack").click(); use()[0].click(); expect(sent).toEqual([{ type: "fight", move: "tack" }]);
  });
  it("같은 전투의 언어를 바꿔도 펴 둔 카드와 초점이 남고, 재주의 수는 한 번만 읽힌다", () => {
    const v = aided();
    show(v);
    const face = aid("tack");
    face.click();
    const btn = use()[0], card = q(".aid")[0];
    btn.focus();
    const copy = env.copy, long = "Test Skill ".repeat(12).trim();
    Object.assign(env, { copy: {
      ...copy, locale: "en",
      SKILL_TEXT: { ...copy.SKILL_TEXT, tack: long },
      T: { ...copy.T, fight: { ...copy.T.fight, use: "[use]", move: { ...copy.T.fight.move, tack: "[tack]" }, side: { ...copy.T.fight.side, hull: "[hull]" } } },
    } });
    Object.assign(env, { copyRevision: env.copyRevision + 1 });
    scene.refresh?.(v, true);
    show(v);
    expect(aid("tack")).toBe(face);
    expect(face.getAttribute("aria-expanded")).toBe("true");
    expect(said(face)).toContain("[tack]");
    expect(use()[0]).toBe(btn);
    expect(btn.textContent).toBe("[use]");
    expect(said(card)).toContain(long);
    expect(said(card).match(/\[hull\] −2/g)).toHaveLength(1);
    expect(document.activeElement).toBe(btn);
    expect(sent).toEqual([]);
    btn.click();
    expect(sent).toEqual([{ type: "fight", move: "tack" }]);
  });
  it("쏙 빠지기는 상대 편 바람에서 포격을 피할 때도 바람을 가져온다고 적는다", () => {
    const gull: View["crew"] = [{ id: "gull", aboard: true, mood: 3, sailed: 0, tale: 0 }], none = { hull: 0, sail: 0, crew: 0 };
    const card = (wind: -1 | 0 | 1, shown: Fight["shown"]) => {
      const v = view({ wind, shown }, { crew: gull }), x = v.sea!.fight!; show({ ...v, sea: { ...v.sea!, fight: { ...x, can: [...x.can, "slip"], guess: { ...x.guess, slip: { me: none, them: none } } } } });
      if (use().length === 0) aid("slip").click(); return q(".aid")[0].textContent;
    };
    expect(card(-1, "iron")).toContain(T.fight.windUs); expect(card(0, "iron")).not.toContain(T.fight.windUs); expect(card(0, "heavy")).toContain(T.fight.windUs); expect(card(-1, "open")).not.toContain(T.fight.windUs);
  });
  it("재주 카드가 두 배의 형편을 덮을 만큼 화면이 낮으면 글 상자로 옮긴다", () => {
    show(aided()); const box = (top: number, bottom: number) => ({ top, bottom }) as DOMRect, sides = q(".sides")[0], card = el.querySelector<HTMLElement>(".aid")!;
    sides.getBoundingClientRect = () => box(132, 204); card.getBoundingClientRect = () => box(104, 174); aid("tack").click(); expect(card.parentElement!.className).toBe("panel");
    aid("tack").click(); card.getBoundingClientRect = () => box(104, 130); aid("tack").click(); expect(card.parentElement!.className).toBe("aids");
  });
  it("카드를 펴 둔 채 알림이 뜨거나 창이 낮아져 형편을 덮게 되어도 글 상자로 옮긴다", () => {
    show(aided()); const box = (top: number, bottom: number) => ({ top, bottom }) as DOMRect, sides = q(".sides")[0], card = el.querySelector<HTMLElement>(".aid")!;
    sides.getBoundingClientRect = () => box(179, 251); card.getBoundingClientRect = () => box(104, 174); aid("tack").click(); expect(card.parentElement!.className).toBe("aids");
    sides.getBoundingClientRect = () => box(132, 204); show(aided()); expect(card.parentElement!.className).toBe("panel"); expect(use()).toHaveLength(1);
    sides.getBoundingClientRect = () => box(179, 251); show(aided()); expect(card.parentElement!.className).toBe("panel"); // 읽는 동안 오락가락하지 않는다
  });
  it("선원을 태우고 처음 싸울 때 재주를 쓰는 법을 알려 준다", () => {
    const hired = { k: "crew" as const, crew: "star" as const, n: 0, at: 1 }, fought = { k: "fight" as const, foe: "gunner" as const, end: "win" as const, n: 0, at: 1 };
    const can = { aids: ["tack" as const] };
    show(aided(can, { log: [fought, hired] })); expect(text()).toContain(LINES.skill); show(aided({ ...can, turn: 1 }, { log: [fought, hired] })); expect(text()).not.toContain(LINES.skill);
    show(aided({ aids: [] }, { log: [fought, hired] })); expect(text()).not.toContain(LINES.skill); // 모두 풀이 죽어 쓸 수 없다
    show(aided(can, { log: [fought, hired, fought] })); expect(text()).not.toContain(LINES.skill); show(view({}, { log: [fought] })); expect(text()).not.toContain(LINES.skill);
    show(aided(can, { log: [hired] })); expect(text()).toContain(LINES.fight); show(aided({ ...can, turn: 3 }, { log: [hired] })); expect(text()).toContain(LINES.skill); show(aided({ aids: [], turn: 3 }, { log: [hired] })); expect(text()).not.toContain(LINES.skill); // 첫 싸움이면 하는 법부터
  });
  it("우리만 돛이 없으면 바람이 우리 편이 된다고 하지 않는다", () => {
    const card = (me: number, them: number) => { show(aided({ me: { hull: 5, sail: me, crew: 4 }, them: { hull: 5, sail: them, crew: 4 } })); if (use().length === 0) aid("tack").click(); return q(".aid")[0].textContent; };
    const F = T.fight, notes = (s: string | null) => s!.replace(SKILL_TEXT.tack, "");
    expect(notes(card(3, 3))).toContain(F.windUs); expect(notes(card(0, 3))).not.toContain(F.windUs); expect(notes(card(0, 3))).toContain(F.windNone); expect(notes(card(0, 0))).toContain(F.windUs);
  });
  it("쓰고 나면 카드가 접히고 얼굴은 흐리게 남는다", () => {
    show(aided()); aid("tack").click();
    show(view({ mine: "tack", last: "heavy", turn: 1, hits: { me: { hull: 2, sail: 0, crew: 0 }, them: { hull: 0, sail: 0, crew: 0 } } }, { crew }));
    expect(use()).toHaveLength(0); expect(aid("tack").disabled).toBe(true); expect(text()).toContain(T.fight.did(T.fight.move.tack, T.fight.foeMove.heavy));
  });
  it("금화에 정신이 팔린 상대는 멈칫했다고 적는다", () => {
    show(view({ mine: "bribe", last: "heavy", turn: 1 }, { crew })); expect(text()).toContain(T.fight.did(T.fight.move.bribe, T.fight.stun));
  });
  it("끊겼거나 싸움이 끝나면 쓸 수 없다", () => {
    show(aided()); aid("tack").click(); show(aided(), false); expect(aid("tack").disabled).toBe(true); expect(use()[0].disabled).toBe(true);
    show(aided({ end: "win", turn: 2 })); expect(q(".aids")).toHaveLength(0);
  });
});
