// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Env, Scene } from "../../frame/app";
import { createCopy, type Copy } from "../../frame/copy";
import { locales } from "../../server/generated/locales";
import { readBundle } from "../../shared/copy/bundle";
import { logScene } from "../../frame/scenes/log";
import { portScene } from "../../frame/scenes/port";
import { CREW_TEXT, TRIP_TEXT } from "../../shared/content/crew";
import { LINES } from "../../shared/content/lines";
import { TALES } from "../../shared/content/tales";
import { RULES, TRIPS } from "../../shared/game/rules";
import { makeView } from "../../shared/game/view";
import type { Action, Game, LogEntry, Mate, PartId, View } from "../../shared/schema";
import { giveGift } from "../../shared/game/events";
import { T } from "../../shared/text";
import { atFar, farCatalog as cat } from "../helpers/far";
import { testEnv } from "./env";

// 가장 큰 배로 다니는 항구: 섬 이야기, 사연, 투자, 조선소의 가장 큰 배, 섬 찾기, 먼 바다의 일지
const P = T.port;
let sent: Action[]; let opened: unknown[][]; let scene: Scene; let el: HTMLElement;
let env: Env, copy: Copy, copyRevision: number;
const mount = (make: (env: Env) => Scene) => { if (el) scene.destroy(); scene = make(env); el = scene.el; document.body.replaceChildren(el); };
beforeEach(() => {
  sent = []; opened = [];
  const base = testEnv({}, cat);
  copy = base.copy; copyRevision = 0;
  env = {
    ...base,
    get copy() { return copy; },
    get copyRevision() { return copyRevision; },
    act(a) { sent.push(a); return true; },
    open(...a) { opened.push(a); },
  };
  mount(portScene());
});
afterEach(() => scene.destroy());
const at = (port: string, g: Partial<Game> = {}, p: Partial<NonNullable<View["port"]>> = {}, over: Partial<View> = {}): View => {
  const v = makeView(atFar(port, g), { cat, blowing: false, codex: [], notices: [], problem: null });
  return { ...v, port: { ...v.port!, ...p }, ...over };
};
const show = (v: View, online = true) => scene.update(v, online);
const q = (sel: string, from: ParentNode = el) => [...from.querySelectorAll<HTMLButtonElement>(sel)].filter((e) => !e.closest("[hidden]"));
const one = (sel: string) => { const all = q(sel); expect(all, sel).toHaveLength(1); return all[0]; };
const tab = (name: string) => one(`button[data-tab="${name}"]`).click();
/** 지금 보이는 글. 숨은 칸의 글은 뺀다. */
const text = () => { const copy = el.cloneNode(true) as HTMLElement; for (const x of copy.querySelectorAll("[hidden]")) x.remove(); return copy.textContent!; };
const mate = (id: Mate["id"], over: Partial<Mate> = {}): Mate => ({ id, aboard: true, mood: 3, sailed: 0, tale: 0, ...over });

it("상단 갱신은 돈과 적재량 전체 및 항구 읽기 이름을 유지한다", () => {
  const amount = 123_456_789;
  const v = at("z1", { money: amount, bonds: { z1: RULES.bond.steps[1] }, pastVisits: { z1: 2 } }, {}, { cells: { used: 24, max: 24 } });
  for (const locale of ["en", "ko"] as const) {
    const translated = createCopy(readBundle(locales[locale], locale));
    const name = locale === "en" ? "Harbor of the Two Western Lighthouses" : "서쪽에 두 등대가 나란히 선 긴 이름의 항구";
    copy = { ...translated, cat: { ...cat, ports: cat.ports.map((p) => p.id === "z1" ? { ...p, name } : p) } };
    copyRevision++;
    show(v);
    const hud = el.querySelector(".hud")!;
    expect(hud.textContent).toContain(copy.T.port.won(amount));
    expect(hud.textContent).toContain(copy.T.port.of(24, 24));
    const heading = hud.querySelector("b")!, bond = hud.querySelector<HTMLElement>("em:not([hidden])")!;
    expect(heading.textContent).toBe(name);
    expect(heading.title).toBe(name);
    expect(bond.textContent).toBe(copy.T.port.bond[2]);
    expect(bond.title).toBe(copy.T.port.bond[2]);
  }
});

describe("주점의 숨은 섬 이야기", () => {
  const ask = { price: 500, state: "ask" as const };
  it("먼 바다의 항구에서만 보이고, 값을 내고 듣는다. 돈이 모자라면 막는다", () => {
    show(at("z1", {}, { clue: null })); tab("pub"); expect(q("[data-clues]")).toHaveLength(0);
    show(at("z1", {}, { clue: ask })); expect(text()).toContain(LINES.clueOpen); expect(one('[data-act="askClue"]').textContent).toContain(P.won(500));
    one('[data-act="askClue"]').click(); expect(sent).toEqual([{ type: "askClue" }]);
    show(at("z1", { money: 499 }, { clue: ask })); expect(one('[data-act="askClue"]').disabled).toBe(true); expect(text()).toContain(P.poor);
  });
  it("듣고 나면 무엇을 들었는지 바로 보이고, 해도의 섬 찾기로 이어진다. 다른 항구로 가면 사라진다", () => {
    show(at("z1", { clues: { y1: 1 } }, { clue: ask })); tab("pub"); expect(q("[data-heard]")).toHaveLength(0);
    show(at("z1", { clues: { y1: 2 } }, { clue: { price: 500, state: "asked" } })); expect(one("[data-heard]").textContent).toContain("이야기y1"); expect(one("[data-heard]").textContent).toContain(T.isles.steps(2)); expect(text()).toContain(LINES.clueRest);
    expect(q('[data-act="askClue"]')).toHaveLength(0); one('[data-clues] [data-act="isles"]').click(); expect(opened).toEqual([["chart", "isles"]]);
    show(at("z2", { clues: { y1: 2 }, arrivals: 1 }, { clue: ask })); expect(q("[data-heard]")).toHaveLength(0);
  });
  it("방금 들은 이야기는 해도에 다녀와도 그 정박 동안 남는다", () => {
    const make = portScene(); mount(make); show(at("z1", { clues: { y1: 1 } }, { clue: ask })); show(at("z1", { clues: { y1: 2 } }, { clue: { price: 500, state: "asked" } })); tab("pub"); expect(q("[data-heard]")).toHaveLength(1);
    scene.destroy(); mount(make); show(at("z1", { clues: { y1: 2 } }, { clue: { price: 500, state: "asked" } })); expect(q("[data-heard]")).toHaveLength(1);
  });
  it("더 들을 것이 없으면 그렇게 말한다. 못 찾은 섬이 남았으면 다 찾았다고 하지 않는다", () => {
    const all = atFar("z1").sea.discoveries.filter((d) => d.region === "far").map((d) => d.id), told = Object.fromEntries(all.slice(1).map((id) => [id, 3 as const]));
    show(at("z1", { found: all })); tab("pub"); expect(text()).toContain(LINES.clueDone); expect(q('[data-act="askClue"]')).toHaveLength(0);
    show(at("z1", { found: all.slice(0, 1), clues: told })); expect(text()).not.toContain(LINES.clueDone); expect(text()).toContain(LINES.clueAll); expect(q('[data-act="askClue"]')).toHaveLength(0); expect(q('[data-clues] [data-act="isles"]')).toHaveLength(1);
  });
});

describe("선원의 사연", () => {
  const entry = (crew: Mate["id"], part: number, got?: Extract<LogEntry, { k: "tale" }>["got"], n = 0): LogEntry => ({ k: "tale", crew, part, n, at: 1, ...(got === undefined ? {} : { got }) });
  it("할 말이 있는 선원이 있으면 묻고, 누르면 듣는다. 제목은 미리 새지 않는다", () => {
    show(at("z1", { crew: [mate("star")] }, { tale: null })); tab("pub"); expect(q("[data-tale]")).toHaveLength(0);
    show(at("z1", { crew: [mate("star")] }, { tale: { crew: "star", part: 0 } })); expect(text()).toContain(LINES.taleOpen); expect(one("[data-tale]").textContent).not.toContain(LINES.taleOpen); expect(el.innerHTML).not.toContain(TALES.star[0].title);
    one('[data-act="tale"]').click(); expect(sent).toEqual([{ type: "tale", crew: "star" }]);
  });
  it("듣고 나면 그 정박 동안 이야기와 받은 것이 펴져 있다", () => {
    show(at("z1", { crew: [mate("star", { tale: 1 })], log: [entry("star", 0, { money: 150 })] })); tab("pub");
    for (const s of [TALES.star[0].title, ...TALES.star[0].said, T.sea.got.money(150)]) expect(one("[data-tale]").textContent).toContain(s);
    expect(q('[data-act="tale"]')).toHaveLength(0); expect(text()).not.toContain(LINES.taleAll);
    show(at("z1", { arrivals: 1, crew: [mate("star", { tale: 1 })], log: [entry("star", 0, { money: 150 })] })); expect(q("[data-tale]")).toHaveLength(0);
  });
  it("같은 정박에서 열린 사연과 선원 행을 유지하며 새 글을 보여 준다", () => {
    const v = at("z1", { crew: [mate("star", { tale: 1 })], log: [entry("star", 0, { money: 150 })] });
    show(v);
    tab("pub");
    const tale = one("[data-tale]"), row = one("[data-mate]");
    tale.focus();
    const { TALES, CREW_TEXT } = env.copy;
    const star = [...TALES.star];
    star[0] = { ...star[0], title: "TALE-TITLE", said: ["TALE-PARAGRAPH"] };
    copy = { ...copy, TALES: { ...TALES, star }, CREW_TEXT: { ...CREW_TEXT, star: { ...CREW_TEXT.star, name: "CREW-NAME" } } };
    copyRevision++;
    show(v);
    expect(document.activeElement).toBe(tale);
    expect(one("[data-tale]")).toBe(tale);
    expect(one("[data-mate]")).toBe(row);
    for (const s of ["TALE-TITLE", "TALE-PARAGRAPH", "CREW-NAME", T.sea.got.money(150)]) expect(tale.textContent).toContain(s);
    expect(row.textContent).toContain("CREW-NAME");
    expect(sent).toEqual([]);
  });
  it("섬 이야기 대신 돈을 받았으면 까닭을 적는다", () => {
    const paid = entry("star", 2, { money: 600 }), hear = (log: LogEntry[], g: Partial<Game> = {}) => { scene.destroy(); mount(portScene()); show(at("q1", { crew: [mate("star", { tale: 3 })], log, ...g })); tab("pub"); return one("[data-tale]").textContent!; };
    const small = hear([paid], { grade: 2 }); expect(small).toContain(P.tale.early); expect(small).not.toContain(T.sea.got.clueKnown); // 아직 먼 바다에 못 간다
    const same = hear([paid, { k: "grade", grade: 3, n: 0, at: 2 }]); expect(same).toContain(P.tale.early); // 듣고 나서 같은 정박에 배를 바꿨다
    const all = hear([{ k: "grade", grade: 3, n: 0, at: 0 }, paid]); expect(all).toContain(T.sea.got.clueKnown); expect(all).not.toContain(P.tale.early); // 다 들은 이야기다
    const told = hear([entry("star", 2, { clue: { id: "y1", step: 1 } })]); expect(told).not.toContain(T.sea.got.clueKnown); expect(told).not.toContain(P.tale.early);
  });
  it("마지막 토막에는 늘어난 재주를 알린다", () => {
    show(at("z1", { crew: [mate("star", { tale: 4 })], log: [entry("star", 3)] })); tab("pub");
    expect(one("[data-tale]").textContent).toContain(P.tale.grown(TRIP_TEXT.speed(TRIPS.speed[2]))); expect(one("[data-tale]").textContent).toContain(LINES.taleAll); expect(one("[data-tale]").textContent).toContain(CREW_TEXT.star.name);
  });
});

describe("항구 투자", () => {
  const invest = (step: number, price: number | null, warm = true) => ({ invest: { step, price, warm } });
  it("부두에 있다. 친해야 투자할 수 있고, 다음 단계에서 무엇이 느는지 미리 알려 준다", () => {
    show(at("z1", {}, { invest: null })); tab("pier"); expect(q("[data-invest]")).toHaveLength(0);
    show(at("z1", {}, invest(0, 300, false))); expect(one("[data-invest]").textContent).toContain(LINES.investCold); expect(q('[data-act="invest"]')).toHaveLength(0);
    // 화가 난 항구는 의뢰를 안 준다. 의뢰부터 하라거나 한산하다고 하지 않는다.
    const angry = at("z1", {}, { ...invest(0, 300, false), owner: { id: "lamp", standing: "hostile" }, offers: [], errand: null }); show(angry); expect(one("[data-invest]").textContent).toContain(LINES.investHostile); expect(text()).not.toContain(LINES.investCold); expect(text()).not.toContain(LINES.idlePier); expect(text()).toContain(LINES.hostile);
    show(at("z1", {}, invest(0, 300))); expect(text()).toContain(LINES.investOpen); expect(text()).toContain(P.invest.next[0]); one('[data-act="invest"]').click(); expect(sent).toEqual([{ type: "invest" }]);
    show(at("z1", {}, invest(1, 900))); expect(text()).toContain(LINES.invest[0]); expect(text()).toContain(P.invest.next[1]); expect(text()).toContain(P.invest.step(1));
    show(at("z1", {}, invest(2, 2_400))); expect(text()).toContain(P.invest.nextShare(RULES.invest.share.far)); show(at("p1", {}, invest(2, 2_400))); expect(text()).toContain(P.invest.nextShare(RULES.invest.share.near));
    show(at("z1", {}, invest(3, null))); expect(text()).toContain(LINES.invest[2]); expect(q('[data-act="invest"]')).toHaveLength(0);
  });
  it("돈이 모자라면 막는다", () => { show(at("z1", { money: 299 }, invest(0, 300))); tab("pier"); expect(one('[data-act="invest"]').disabled).toBe(true); expect(one("[data-invest]").textContent).toContain(P.poor); });
  it("들어오며 받은 몫은 시장에는 한 줄로, 부두에는 갑판장의 말과 함께 보인다", () => {
    show(at("z1", {}, { share: 300 })); expect(one("[data-paid]").textContent).toBe("투자 몫 · +300G"); tab("pier"); expect(one("[data-share]").textContent).toContain(LINES.dividend); expect(text()).not.toContain(P.paidHead);
    show(at("z1", { log: [{ k: "job", text: "c1", to: "z1", pay: 90, n: 0, at: 1 }] }, { share: 300 })); tab("market"); expect(one("[data-paid]").textContent).toBe("의뢰 1건 완료, 투자 몫 · +390G");
    scene.arrived?.(); expect(el.querySelector(".fanfare")!.textContent).toContain("+390G");
  });
});

describe("안개 항구 조선소 이야기", () => {
  it("판과 포를 다 파는 안개 항구에서, 가진 판과 포가 처음 것뿐일 때만 한다", () => {
    const says = (port: string, yard: PartId[]) => { show(at(port, {}, { yard })); tab("yard"); return text().includes(LINES.fogYard); };
    expect(says("q1", ["plate-oak", "plate-iron", "gun-long"])).toBe(true);
    expect(says("q1", ["plate-oak", "plate-iron", "plate-cork"])).toBe(false); // 포가 없다
    expect(says("z1", ["sail-big", "plate-iron", "gun-long"])).toBe(false); // 먼 바다의 항구다
  });
});
describe("가장 큰 배", () => {
  it("안개 항구의 조선소에서만 바꿀 수 있고, 가까운 항구에서는 다음 목표로만 보인다", () => {
    show(at("p1", { grade: 2, money: 100 })); tab("yard"); expect(q('[data-act="upgrade"]')).toHaveLength(0); expect(one("[data-goal]").textContent).toContain(T.goal.big); expect(one("[data-goal]").textContent).toContain(T.goal.bigNote);
    expect(one("[data-goal]").textContent).toContain(P.goalLeft(RULES.grade3Price - 100));
    show(at("q1", { grade: 2 })); expect(one('[data-act="upgrade"]').textContent).toContain(P.won(RULES.grade3Price)); expect(one('[data-act="upgrade"]').textContent).toContain(P.upgradeFar); expect(text()).toContain(LINES.farShip);
    show(at("q1", { grade: 2, money: 100 })); expect(one('[data-act="upgrade"]').disabled).toBe(true); expect(text()).toContain(P.goalLeft(RULES.grade3Price - 100));
  });
  it("바꾸고 나면 축하하고, 새 배 이야기와 먼 바다의 해도로 이어진다. 목표는 숨은 섬이 된다", () => {
    show(at("q1", { grade: 2 })); show(at("q1")); expect(el.querySelector(".fanfare")!.textContent).toContain(P.newShip); expect(one('button[data-tab][aria-pressed="true"]').dataset.tab).toBe("yard");
    expect(q('[data-act="upgrade"]')).toHaveLength(0); expect(text()).toContain(LINES.grade3); expect(one("[data-goal]").textContent).toContain(T.goal.isles(0, 6)); one('[data-act="openChart"]').click(); expect(opened).toEqual([["chart", "far"]]);
  });
  it("처음부터 가장 큰 배로 켜면 축하하지 않는다", () => { show(at("q1")); expect(el.querySelector(".fanfare")).toBeNull(); tab("yard"); expect(q('[data-act="openChart"]')).toHaveLength(0); });
});

describe("먼 바다의 출항과 시장", () => {
  it("마지막 항해는 알려진 직항을 우선하고 없으면 알려진 한 번 경유만 안내한다", () => {
    const base = at("q1");
    const v: View = {
      ...base,
      captain: { ...base.captain, dream: "promise" },
      ports: base.ports.map((p) => ({ ...p, known: ["q1", "q2", "z1", "z2"].includes(p.id) })),
      routes: [["q1", "q2"], ["z1", "q2"], ["q1", "z2"]],
    };
    const port = v.port!, trip = { ms: 60_000, tailwindMs: 0, supply: 2 };
    const last = { ...trip, ok: false, needs: [{ k: "port" as const, n: 0, max: 1 }], pays: { money: 0, goods: {} } };
    const render = (state: View, ...next: string[]) => show({ ...state, port: { ...port, last, departs: next.map((to) => ({ ...trip, to })) } });
    const name = (id: string) => cat.ports.find((p) => p.id === id)!.name;
    const row = () => el.querySelector('[data-last] [data-need="port"]')!;
    render(v, "q2", "z2"); tab("depart");
    expect(row().querySelector("p")?.textContent).toBe(name("z2"));
    render(v, "q2");
    expect(row().querySelector("p")?.textContent).toBe(T.log.voyage(name("q2"), name("z1")));
    for (const unknown of ["q2", "z1"]) {
      render({ ...v, ports: v.ports.map((p) => p.id === unknown ? { ...p, known: false } : p) }, "q2");
      expect(row().querySelector("p")).toBeNull();
      expect(row().textContent).not.toContain(name(unknown));
    }
    render({ ...v, routes: [["q1", "q2"], ["q1", "z2"]] }, "q2");
    expect(row().querySelector("p")).toBeNull();
    render(v); // 해도에 길이 있어도 지금 출항 목록에 없는 첫 구간은 쓰지 않는다.
    expect(row().querySelector("p")).toBeNull();
    render({ ...v, grade: 2 }, "q2");
    expect(row().querySelector("p")).toBeNull();
  });
  it("항구로 갈 만큼은 있어도 섬을 찾으러 갈 만큼 없으면 보급을 채우라고 한다", () => {
    const need = (supply: number) => { show(at("z1", { supply })); tab("depart"); return q('[data-prep] [data-act="supply"]').length; };
    expect(need(4)).toBe(1); expect(need(5)).toBe(0);
  });
  it("보급을 덜 쓰는 선원이 타면 시장의 말도 그만큼 준다", () => {
    for (const [tale, fog, far] of [[0, 1, 3], [4, 1, 2]]) {
      const v = at("z1", { crew: [{ id: "gull", aboard: true, mood: 3, sailed: 0, tale }] }); show(v); tab("market");
      expect(text()).toContain(P.supplyFar(fog, far)); expect(v.port!.departs.some((d) => d.supply === far)).toBe(true);
    }
    expect(P.supplyFar(1, 3)).not.toContain("안개");
  });
  it("처음 나설 때는 보급을 챙기라고 하고, 첫 먼 항구에서는 섬을 어떻게 찾는지 알려 준다", () => {
    show(at("q2")); tab("depart"); expect(text()).toContain(LINES.farTrip); expect(one('button[data-to="z1"]').textContent).toContain(P.useSupply(4));
    show(at("z1")); tab("market"); expect(text()).toContain(LINES.farIn); expect(text()).toContain(P.supplyFar(2, 4));
    show(at("z1", { memo: { z2: { n: 1, sell: {} } } })); expect(text()).not.toContain(LINES.farIn);
  });
  it("숨은 섬을 찾으러 갈 수 있으면 출항에 그 줄이 있고, 해도에서 자리를 고르게 한다", () => {
    show(at("z1", {}, { explore: null })); tab("depart"); expect(q('[data-act="isles"]')).toHaveLength(0);
    show(at("z1", {}, { explore: { ms: 1_680_000, tailwindMs: 0, supply: 5 } })); for (const s of [T.sea.seeking, P.useSupply(5), P.minutes(28)]) expect(one('[data-act="isles"]').textContent).toContain(s);
    one('[data-act="isles"]').click(); expect(opened).toEqual([["chart", "isles"]]); expect(sent).toEqual([]);
  });
  it("먼 항구에서 맡은 의뢰의 덤은 불어난 돈으로 적는다", () => {
    const job = (from: string) => ({ id: `j-${from}`, text: "zc", kind: "carry" as const, foe: null, from, to: "z2", good: null, count: 0, cells: 2, pay: 100, gift: { kind: "money" as const, size: "m" as const } });
    show(at("z1", {}, { offers: [job("z1")] })); tab("pier"); expect(one('[data-job="j-z1"]').textContent).toContain(P.giftMoney(RULES.event.money.m * RULES.region.far.rich));
    show(at("z1", { jobs: [job("p1")] }, { offers: [] })); one('button[data-act="jobs"]').click(); expect(one('[data-job="j-p1"]').textContent).toContain(P.giftMoney(RULES.event.money.m));
    // 섬 이야기를 덤으로 준다던 의뢰: 그사이 다 들었으면 실제로 받을 돈을 적는다.
    const tale = { ...job("p1"), gift: { kind: "clue" as const } }, all = Object.fromEntries(atFar("z1").sea.discoveries.filter((d) => d.region === "far").map((d) => [d.id, 3 as const]));
    show(at("z1", { jobs: [tale] }, { offers: [] })); expect(one('[data-job="j-p1"]').textContent).toContain(P.giftClue);
    show(at("z1", { jobs: [tale], clues: all }, { offers: [] })); expect(one('[data-job="j-p1"]').textContent).not.toContain(P.giftClue); expect(one('[data-job="j-p1"]').textContent).toContain(P.giftMoney(giveGift(atFar("z1", { clues: all, money: 0 }), tale.gift).money));
  });
});

it("일지에는 먼 바다의 도감이 따로 있고, 가장 큰 배와 투자와 사연과 섬 이야기가 적힌다", () => {
  scene.destroy(); const log = logScene()(env); el = log.el; document.body.replaceChildren(el);
  const entries: LogEntry[] = [{ k: "grade", grade: 3, n: 1, at: 1 }, { k: "invest", port: "z1", step: 2, n: 1, at: 2 }, { k: "tale", crew: "star", part: 2, got: { clue: { id: "y2", step: 1 } }, n: 1, at: 3 }, { k: "job", text: "zc", to: "z1", pay: 90, got: { clue: { id: "y2", step: 2 } }, n: 1, at: 4 }, { k: "voyage", from: "z1", to: "z1", events: [], n: 2, at: 5 }];
  log.update(at("z1", { found: ["y1"], log: entries }, {}, { codex: ["y1"] }), true); one('button[data-part="found"]').click();
  expect(q("[data-codex]").map((e) => e.dataset.codex)).toEqual(["near", "fog", "far"]); expect(q('[data-codex="far"] [data-found]')).toHaveLength(1); expect(q('[data-codex="far"] [data-unfound]')).toHaveLength(5); expect(one('[data-codex="far"] h3').textContent).toBe(`${T.log.codexFar} 1/6`); expect(text()).not.toContain("먼섬y2"); one('button[data-part="past"]').click();
  for (const s of [T.log.grade3, T.log.invest("먼z1", 2), T.log.tale(CREW_TEXT.star.name, TALES.star[2].title), T.sea.got.clue("이야기y2", 1), P.giftClueGot(T.sea.got.clue("이야기y2", 2)), T.log.explore("먼z1")]) expect(text()).toContain(s);
  expect(text()).not.toContain("먼섬y2"); expect(one("[data-goal]").textContent).toContain(T.goal.isles(1, 6));
});
