// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env, Scene } from "../../frame/app";
import { fogScene, seaScene } from "../../frame/scenes/sea";
import { LINES, PART_TEXT } from "../../shared/content/index";
import type { Catalog, Choice } from "../../shared/content/types";
import { CREW_TEXT, ROLE_TEXT } from "../../shared/content/crew";
import { choiceNotes } from "../../shared/game/events";
import { RULES } from "../../shared/game/rules";
import { live, makeView } from "../../shared/game/view";
import type { Action, Game, Got, Mate, View, VoyageEvent } from "../../shared/schema";
import { T } from "../../shared/text";
import { testCatalog as cat } from "../helpers/catalog";
import { farCatalog, farSea } from "../helpers/far";
import { event, MIN } from "../helpers/game";
import { portView, seaView } from "../helpers/view";
import { testEnv } from "./env";

let sent: Action[]; let el: HTMLElement; let scene: Scene; let env: Env;
const mount = (make: (e: Env) => Scene, catalog: Catalog = cat) => {
  if (el) scene.destroy();
  env = testEnv({ act: (a) => { sent.push(a); return true; } }, catalog);
  scene = make(env); el = scene.el; document.body.replaceChildren(el);
};
beforeEach(() => { sent = []; mount(seaScene()); });
afterEach(() => { scene.destroy(); }); // 닫지 않으면 시험이 끝난 뒤에도 바다를 그리려 든다
const show = (v: View, online = true) => scene.update(v, online);
const vis = (e: Element) => !e.closest("[hidden]");
const q = (sel: string) => [...el.querySelectorAll<HTMLButtonElement>(sel)].filter(vis);
const text = () => q(".body, .hud").map((e) => e.textContent).join(" ");
const open = (id: string, o: Partial<View> = {}) => seaView(o, { sailedMs: 5 * MIN, events: [event({ id, atMs: 3 * MIN, state: "open" })] });
const done = (id: string, choice: number, outcome: number, o: Partial<View> = {}, got: Got = {}) => seaView(o, { sailedMs: 5 * MIN, events: [event({ id, atMs: 3 * MIN, state: "done", choice, outcome, got })] });

describe("가는 중", () => {
  it("갈 곳과 남은 시간이 보이고, 처음 가는 항구의 이름은 새지 않는다", () => {
    show(seaView({ blowing: true }, { sailedMs: 90_000 }));
    expect(q(".hud b")[0].textContent).toBe(T.sea.bound("둘째 불빛")); expect(q(".hud em")[0].textContent).toBe(T.port.minutes(9)); expect(text()).not.toContain("항구이");
    expect(text()).toContain(T.port.hull(10, 10));
    expect(LINES.blow.some((s) => text().includes(s))).toBe(true);
    expect(q("button")).toHaveLength(0);
  });
  it("시간 보정으로 분과 배 위치만 바뀌고 입항은 실제 도착을 기다린다", () => {
    const sail = (sailedMs: number) => seaView({ blowing: true }, { sailedMs, events: [] });
    show(sail(MIN - 1));
    expect(q(".hud em")[0].textContent).toBe(T.port.minutes(10));
    scene.progress!(sail(MIN));
    expect(q(".hud em")[0].textContent).toBe(T.port.minutes(9));
    scene.progress!(live(sail(MIN), 9 * MIN));
    expect(q("[data-ship]")[0].style.left).toBe("100%");
    expect(q('[data-act="enter"]')).toHaveLength(0);
    show(sail(10 * MIN));
    expect(q('[data-act="enter"]')).toHaveLength(1);
  });
  it("안개 해역·먼 바다·지도 밖에서는 그 바다의 바람 말도 섞인다", () => {
    const v = seaView({ blowing: true, arrivals: LINES.blow.length }, { sailedMs: 90_000 });
    show(v); expect(text()).toContain(LINES.blow[0]);
    for (const region of ["fog", "far", "off"] as const) {
      show({ ...v, ports: v.ports.map((p) => (p.id === "p2" ? { ...p, region } : p)) }); expect(text()).toContain(LINES.blowAt[region][0]);
    }
  });
  it("보급품이 모자라 느리게 가면 갑판장도 빨리 간다고 하지 않는다", () => {
    show(seaView({ blowing: true, arrivals: 0 }, { sailedMs: 90_000, short: true }));
    expect(text()).toContain(LINES.lean[0]); expect(text()).toContain(T.sea.short); expect(LINES.blow.some((s) => text().includes(s))).toBe(false);
  });
  it("바람이 멈추면 갑판장의 말이 바뀌고, 어떻게 하면 가는지 알린다", () => { show(seaView()); expect(text()).toContain(T.sea.calm); expect(LINES.calm.some((s) => text().includes(s))).toBe(true); });
  it("보급이 모자란 항해와 남은 순풍을 알린다", () => {
    show(seaView({ tailwindMs: 4 * MIN }, { short: true })); expect(text()).toContain(T.sea.short); expect(text()).toContain(T.sea.tailwind(4));
  });
  it("뱃길 위에 배와 만난 사건의 자리가 있다", () => {
    show(open("d1"));
    const way = q("[data-way]")[0];
    expect(way.querySelector<HTMLElement>("[data-ship]")!.style.left).toBe("50%");
    expect(way.querySelector<HTMLElement>("[data-event]")!.style.left).toBe("30%");
  });
});

describe("도착하면 할 일", () => {
  const job = (o = {}) => ({ id: "j1", text: "c1", kind: "carry" as const, foe: null, from: "p1", to: "p2", good: null, count: 0, cells: 3, pay: 70, gift: null, ...o });
  const todo = () => q("[data-todo]");
  const fetch = (o = {}) => job({ id: "f", text: "g1", kind: "fetch", good: "salt", count: 4, cells: 0, pay: 173, ...o }), line = () => q("[data-todo] p")[0].textContent;
  it("입항하면 끝낼 의뢰와 삯이 한 줄로 보인다. 여럿이면 하나와 나머지의 수다", () => {
    show(seaView({ jobs: [job(), job({ id: "j2", to: "p3", pay: 999 })] }, {})); expect(line()).toBe("입항하면 · 짐 나르기 · 70G"); expect(q("[data-todo] h3")).toHaveLength(0);
    show(seaView({ jobs: [job({ id: "h", kind: "hunt", foe: "red", cells: 0 }), fetch(), job()], errand: job({ id: "e", text: "errand", kind: "errand" }), goods: { salt: 4 } }));
    expect(line()).toBe("입항하면 · 소금 4개 건네기 · 173G 외 2건");
  });
  it("모자란 의뢰와 현상금뿐이면 그 줄이 없다", () => {
    show(seaView({ jobs: [fetch(), job({ id: "h", kind: "hunt", foe: "red", cells: 0 })] })); expect(todo()).toHaveLength(0);
    show(seaView({ jobs: [fetch()], goods: { salt: 3 } })); expect(todo()).toHaveLength(1); expect(q("[data-todo] p")).toHaveLength(0);
  });
  it("실은 짐이 보인다. 없으면 칸도 없다", () => {
    show(seaView({ goods: { salt: 4 } })); expect(q("[data-todo] p")).toHaveLength(0);
    const pic = q("[data-todo] .pic")[0];
    expect(pic.textContent).toBe("소금 4개 있음");
    expect(pic.querySelector(".count > span")!.textContent).toBe("4");
    show(seaView({ goods: { salt: 0 } })); expect(todo()).toHaveLength(0);
    show(seaView({ goods: { salt: 2 } })); expect(q("[data-todo] .pic")[0].textContent).toBe("소금 2개 있음");
  });
  it("사건이 열리면 선택에 자리를 내준다", () => { show(open("h1", { jobs: [job()] })); expect(todo()).toHaveLength(0); show(done("d1", 1, 0, { jobs: [job()] })); expect(todo()).toHaveLength(1); });
  it("돈도 위쪽에 보인다", () => { show(seaView({ money: 1234 })); expect(q(".hud")[0].textContent).toContain("1,234G"); });
});

describe("사건", () => {
  it("글과 선택이 나오고, 치를 것과 확률이 글자로 붙는다", () => {
    show(open("h1"));
    expect(text()).toContain("연기가 보인다.");
    const [a, b] = q("button[data-choice]");
    expect(a.textContent).toContain("다가간다"); expect(a.textContent).toContain(T.tag.longer(5)); expect(a.textContent).toContain(T.tag.odds("find", true));
    expect(b.textContent).toBe("지나친다");
    a.click();
    expect(sent).toEqual([{ type: "choose", event: 0, choice: 0 }]);
  });
  it("치를 것과 위험과 얻을 것을 이름 아래에 저마다 다른 조각으로 보인다", () => {
    const v = open("h1"), text = cat.events.find((e) => e.id === "h1")!; show(v);
    const parts = [...q("button[data-choice]")[0].querySelectorAll("small > span:not([hidden])")].map((s) => [s.className, s.textContent]), notes = choiceNotes(T.tag, text.choices[0]);
    expect(parts).toEqual(notes.map((n) => [n.k, n.text])); expect(new Set(notes.map((n) => n.k)).size).toBeGreaterThan(1);
  });
  it("지난 항해에 만났던 사건이면 갑판장이 알아본다", () => {
    const met = (id: string): View["log"] => [{ k: "voyage", from: "p1", to: "p2", events: [{ id, choice: 0, outcome: 0 }], n: 1, at: 1 }];
    const say = () => q(".say")[0].textContent!;
    show(open("w1", { log: met("w1") })); expect(q(".say b")[0].textContent).toBe(`${T.port.bosun} · ${LINES.metAgain.weather}`); expect(say()).toContain("비가 온다.");
    show(open("d1", { log: met("w1"), revision: 2 })); expect(say()).toContain("통이 떠 있다."); expect(say()).not.toContain(LINES.metAgain.drift);
    show(open("d1", { log: [], revision: 3 })); expect(q(".say b")[0].textContent).toBe(T.port.bosun);
  });
  it("다시 만난 사건이면 가장 최근에 고른 선택에 그렇다고 적는다", () => {
    const met = (choice: number, n: number): View["log"][number] => ({ k: "voyage", from: "p1", to: "p2", events: [{ id: "w1", choice: 0, outcome: 0 }, { id: "d1", choice, outcome: 0 }], n, at: n });
    const was = () => q("button[data-choice]").map((b) => [...b.querySelectorAll<HTMLElement>(".was")].filter((s) => !s.hidden).map((s) => s.textContent).join(""));
    show(open("d1", { log: [met(0, 1), met(1, 2)] })); expect(was()).toEqual(["", T.sea.was]);
    show(open("d1", { log: [met(1, 1), met(0, 2)], revision: 2 })); expect(was()).toEqual([` · ${T.sea.was}`, ""]); // 조각이 있으면 화면 읽기용 틈이 앞에 붙는다
    show(open("d1", { log: [], revision: 3 })); expect(was()).toEqual(["", ""]);
  });
  it("싸움이 열리는 선택이 있는 사건에는 지난번 선택을 적지 않는다. 싸운 것은 일지에 남지 않아 다른 선택에 잘못 붙는다", () => {
    const log: View["log"] = [{ k: "voyage", from: "p1", to: "p2", events: [{ id: "b-red", choice: 1, outcome: 0 }], n: 1, at: 1 }];
    show(open("b-red", { log })); expect(q(".was").filter((s) => !s.hidden)).toHaveLength(0);
  });
  it("치를 수 없는 선택은 막힌다", () => {
    const v = open("d1"); v.sea!.events[0].can = [false, true]; show(v);
    expect(q("button[data-choice]").map((b) => b.disabled)).toEqual([true, false]);
  });
  it("보급품이나 돈이 모자라 막힌 선택은 그 조각에 모자란다고 적는다. 채우면 지운다", () => {
    const supply = (v: View) => { v.sea!.events[0].can = [v.supply >= 1, true]; return v; }, chip = () => q("button[data-choice]")[0].querySelector("small")!.textContent;
    show(supply(open("d1", { supply: 0 }))); expect(chip()).toContain(` · ${T.tag.lack.supply}`); // 화면 읽기에도 앞 조각과 갈린다
    show(supply(open("d1", { supply: 3, revision: 4 }))); expect(chip()).toContain(T.tag.supply(1)); expect(chip()).not.toContain(T.tag.lack.supply);
    const money = (v: View) => { v.sea!.events[0].can = [v.money >= RULES.event.money.s, true]; return v; };
    show(money(open("s1", { money: 0 }))); expect(chip()).toContain(T.tag.lack.money);
    show(money(open("s1", { money: 0 })), false); expect(chip()).toContain(T.tag.lack.money); // 끊겨도 모자란 것은 모자란 것이다
    show(money(open("s1", { money: 99_999, revision: 5 }))); expect(chip()).not.toContain(T.tag.lack.money);
    expect(q("button[data-choice]")[1].textContent).not.toContain(T.tag.lack.money);
  });
  it("같은 사건에 상태만 새로 오면 초점이 남는다", () => {
    show(open("h1")); const b = q("button[data-choice]")[1]; b.focus(); show(open("h1", { revision: 9 }));
    expect(document.activeElement).toBe(b);
  });
  it("거저 지나치기는 맨 끝에 보이고, 누르면 제 번호로 보낸다", () => {
    const h1 = cat.events.find((e) => e.id === "h1")!, [go, pass] = h1.choices;
    mount(seaScene(), { ...cat, events: [{ ...h1, choices: [go, { ...pass, pass: true }, { ...go, label: "살핀다" }] }] });
    const v = open("h1"); v.sea!.events[0].can = [true, true, true]; show(v);
    const all = q("button[data-choice]");
    expect(all.map((b) => b.querySelector("span")!.textContent)).toEqual(["다가간다", "살핀다", "지나친다"]);
    all[1].click(); expect(sent).toEqual([{ type: "choose", event: 0, choice: 2 }]);
  });
  it("싸움이 열리는 선택은 전투라고 알린다", () => { show(open("b-red")); expect(q("button[data-choice]")[0].textContent).toContain(T.tag.fight); });
  it("선체가 절반 아래면 싸움이 열리는 선택에만 선체가 상했다고 덧붙인다. 고치면 지운다", () => {
    const chip = (i: number) => q("button[data-choice]")[i].querySelector("small")?.textContent ?? "";
    show(open("b-red", { hull: RULES.hullMax / 2 - 1 }));
    expect(chip(0)).toContain(T.port.wornHull); expect(q("button[data-choice]")[0].disabled).toBe(false);
    expect(q("button[data-choice]").slice(1).some((b) => b.textContent!.includes(T.port.wornHull))).toBe(false);
    show(open("b-red", { hull: RULES.hullMax / 2, revision: 7 })); expect(chip(0)).not.toContain(T.port.wornHull);
  });
  it("모르는 사건이 와도 던지지 않는다", () => { const v = open("h1"); v.sea!.events[0].id = "zz"; expect(() => show(v)).not.toThrow(); });
});

describe("결과", () => {
  it("고른 뒤에는 결과 글과 얻고 잃은 것이 나온다", () => {
    show(done("w1", 0, 0, {}, { hurt: 2, lost: 0 })); for (const x of ["흠뻑 젖었다.", T.sea.got.hurt(2), T.sea.got.lostNone]) expect(text()).toContain(x);
    show(done("w1", 0, 0, {}, { hurt: 0 })); expect(text()).toContain(T.sea.got.worn);
    expect(q("button[data-choice]")).toHaveLength(0);
    show(done("w1", 0, 1, {}, { money: 25 })); expect(text()).toContain("+25G");
    const fish = (n: number) => { show(done("d1", 0, 0, { revision: n + 5 }, { goods: { good: "fish", n, of: 3 } })); return text(); };
    expect(fish(3)).toContain(T.sea.got.goods("생선", 3)); expect(fish(1)).toContain(T.sea.got.some("생선", 1)); expect(fish(0)).toContain(T.sea.got.none);
    show(done("s1", 0, 0, {}, { rumor: { port: "p2", good: "oil", dir: "up" } })); expect(text()).toContain(T.sea.got.heard("둘째 불빛", "기름", true));
  });
  it("발견하면 그 곳의 이름과 글, 얻은 부품이 나온다", () => {
    show(done("h1", 0, 0, { arrivals: 2, found: ["f3", "f1"], log: [{ k: "found", id: "f1", n: 2, at: 1 }] }));
    for (const s of ["발견일", "찾았다.", T.sea.foundCount(2, 4), T.sea.part(PART_TEXT["sail-moon"].name)]) expect(text()).toContain(s);
    expect(text()).not.toContain("발견삼");
  });
  it("발견을 보이는 동안은 할 일과 짐이 비키고 갑판장이 작게 말한다. 다음 사건이 열리면 돌아온다", () => {
    const small = () => q(".say")[0].classList.contains("tight");
    const o = { arrivals: 2, found: ["f1"], goods: { salt: 4 }, log: [{ k: "found" as const, id: "f1", n: 2, at: 1 }] };
    show(done("h1", 0, 0, o)); expect(text()).toContain("발견일"); expect(q("[data-todo]")).toHaveLength(0); expect(small()).toBe(true);
    expect(q(".title")[0].textContent).toContain(T.sea.foundCount(1, 4)); // 이름과 한 줄
    show(done("d1", 1, 0, { ...o, found: [], log: [] })); expect(q("[data-todo]")).toHaveLength(1); expect(small()).toBe(false);
  });
  it("한 항해에 둘을 만나, 둘째에서 돈으로 받았으면 첫째 발견물을 다시 보이지 않는다", () => {
    const one = event({ id: "h1", state: "done", choice: 0, outcome: 0, got: { found: "f1" } }), two = event({ id: "h1", state: "done", choice: 0, outcome: 0, got: { money: 60 } });
    const at = (e: ReturnType<typeof event>[]) => show(seaView({ arrivals: 2, found: ["f1", "f2", "f3", "f4"], log: [{ k: "found", id: "f1", n: 2, at: 1 }] }, { sailedMs: 5 * MIN, events: e }));
    at([one]); expect(text()).toContain("발견일");
    at([one, two]); expect(text()).not.toContain("발견일"); expect(text()).toContain("+60G");
  });
  it("예전에 찾은 것은 이번 항해의 결과에 섞이지 않는다", () => {
    show(done("d1", 0, 0, { arrivals: 5, found: ["f1"], log: [{ k: "found", id: "f1", n: 2, at: 1 }] })); expect(text()).not.toContain("발견일");
  });
});

describe("도착", () => {
  const at = (o: Partial<View> = {}, e: ReturnType<typeof event>[] = []) => seaView(o, { sailedMs: 10 * MIN, events: e });
  it("입항하기를 누른다", () => {
    show(at()); expect(text()).toContain(T.label.offPort("둘째 불빛"));
    q('button[data-act="enter"]')[0].click(); expect(sent).toEqual([{ type: "enter" }]);
  });
  it("고르지 않은 사건과 입항하기가 함께 보인다", () => {
    show(at({}, [event({ id: "h1", state: "open" })])); expect(q("button[data-choice]")).toHaveLength(2); expect(q('button[data-act="enter"]')).toHaveLength(1);
    expect(q('button[data-act="enter"]')[0].textContent).toContain(T.sea.passing); expect(q('button[data-act="enter"]')[0].className).toBe("act quiet");
    show(at()); expect(q('button[data-act="enter"]')[0].textContent).toBe(T.sea.enter); expect(q('button[data-act="enter"]')[0].className).toBe("act");
  });
});

it("길잡이가 있으면 그 말을 한다", () => { show(open("h1", { tip: "event" })); expect(text()).toContain("안 골라도 배는 계속 갑니다"); });
it("끊기면 단추가 모두 막힌다", () => {
  show(seaView({}, { sailedMs: 10 * MIN, events: [event({ id: "h1", state: "open" })] }), false);
  expect(q("button").length).toBe(3); expect(q("button").every((b) => b.disabled)).toBe(true);
});
it("바다 자료가 없는 화면이 와도 던지지 않는다", () => { expect(() => show(portView())).not.toThrow(); });
it("안개 앞: 글을 보이고 계속 항해한다", () => {
  mount(fogScene()); show(portView({ fog: "new" })); expect(text()).toContain(LINES.fog);
  const b = q("button"); expect(b).toHaveLength(1); b[0].click(); expect(sent).toEqual([{ type: "fogSeen" }]);
  show(portView({ fog: "new" }), false); expect(b[0].disabled).toBe(true);
});
it("안개 해역에 먼저 다녀온 배에는 처음 가는 듯이 말하지 않는다", () => {
  const v = portView({ fog: "new" });
  mount(fogScene()); show({ ...v, ports: [...v.ports, { ...v.ports[0], id: "q9", region: "fog", known: true, memo: { n: 1, sell: {} } }] });
  expect(text()).toContain(LINES.fogBack); expect(text()).toContain(T.sea.fogTitleBack); expect(text()).not.toContain(LINES.fog);
});
describe("사건 둘이 함께 열려 있을 때", () => {
  const two = (first: Partial<Parameters<typeof event>[0]>): View => seaView({}, { sailedMs: 10 * MIN, events: [event({ id: "h1", state: "open", ...first }), event({ id: "s1", state: "open" })] });
  const next = () => q("button[data-next]");
  it("고른 사건의 결과를 먼저 읽고, 단추를 누르면 다음 사건이다", () => {
    show(two({})); expect(next()).toHaveLength(0); q("button[data-choice]")[0].focus();
    const after = two({ state: "done", choice: 0, outcome: 0 }), h1 = cat.events.find((e) => e.id === "h1")!, s1 = cat.events.find((e) => e.id === "s1")!;
    show(after); expect(text()).toContain(h1.choices[0].outcomes[0].text); expect(text()).not.toContain(s1.text);
    expect(q("button[data-choice]")).toHaveLength(0); expect(document.activeElement).toBe(next()[0]);
    show(after); expect(next()).toHaveLength(1); // 새 상태가 와도 읽던 결과다
    next()[0].click(); expect(text()).toContain(s1.text); expect(text()).not.toContain(h1.choices[0].outcomes[0].text); expect(next()).toHaveLength(0); expect(q("button[data-choice]").length).toBeGreaterThan(0);
  });
  describe("결과를 읽는 중에 다음 사건이 새로 열리면", () => {
    afterEach(() => { vi.useRealTimers(); });
    const h1 = cat.events.find((e) => e.id === "h1")!, s1 = cat.events.find((e) => e.id === "s1")!, said = h1.choices[0].outcomes[0].text;
    const at = (first: "open" | "done", second: "none" | "open"): View => seaView({}, { sailedMs: 10 * MIN, events: [event({ id: "h1", ...(first === "open" ? { state: "open" } : { state: "done", choice: 0, outcome: 0 }) }), ...(second === "open" ? [event({ id: "s1", state: "open" })] : [])] });
    it("읽던 결과를 덮지 않고, 단추를 눌러 넘어간다", () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      show(at("open", "none")); show(at("done", "none")); expect(next()).toHaveLength(0);
      vi.setSystemTime(Date.now() + 10_000); show(at("done", "open"));
      expect(text()).toContain(said); expect(text()).not.toContain(s1.text); expect(next()).toHaveLength(1);
      vi.setSystemTime(Date.now() + 60_000); show(at("done", "open")); expect(text()).toContain(said); // 누르기 전에는 넘어가지 않는다
      next()[0].click(); expect(text()).toContain(s1.text);
    });
    it("고른 지 오래됐으면 새 사건을 바로 보인다", () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      show(at("open", "none")); show(at("done", "none"));
      vi.setSystemTime(Date.now() + 30_000); show(at("done", "open"));
      expect(text()).toContain(s1.text); expect(next()).toHaveLength(0);
    });
  });
  it("하나만 열려 있었으면 바로 결과이고, 다음 단추는 없다", () => {
    const one = (o: Partial<Parameters<typeof event>[0]>) => seaView({}, { sailedMs: 10 * MIN, events: [event({ id: "h1", state: "open", ...o })] });
    show(one({})); show(one({ state: "done", choice: 0, outcome: 0 })); expect(next()).toHaveLength(0); expect(q('button[data-act="enter"]')).toHaveLength(1);
  });
});
it("안개 해역의 발견은 그 해역의 것만 센다", () => {
  const fogId = cat.discoveries.find((d) => d.region === "fog")!.id;
  show(done("h1", 0, 0, { arrivals: 2, found: ["f1", "f2", "f3", "f4", fogId], log: [{ k: "found", id: fogId, n: 2, at: 1 }] }));
  expect(text()).toContain(T.sea.foundCount(1, 6)); expect(text()).not.toContain("5/4");
});

describe("먼 바다", () => {
  const farView = (g: Game, over: Partial<View> = {}): View => ({ ...makeView(g, { cat: farCatalog, blowing: true, codex: [], notices: [], problem: null }), ...over });
  const at = (id: string, choice: number, outcome: number, got: Got = {}, voyage: object = {}, over: Partial<Game> = {}): View => farView(farSea("u1", { events: [event({ id, atMs: 3 * MIN, state: "done", choice, outcome, got })], ...voyage }, over));
  const mate = (id: Mate["id"], aboard = true): Mate => ({ id, aboard, mood: 0, sailed: 0, tale: 0 });
  beforeEach(() => { mount(seaScene(), farCatalog); });
  it("선원에게 맡기는 선택은 그 직책의 선원이 타고 있을 때만 보이고, 맡을 선원의 이름이 붙는다", () => {
    const choice = () => q('[data-choice="2"]');
    show(farView(farSea("u1"))); expect(choice()).toHaveLength(0); expect(q("[data-choice]")).toHaveLength(2);
    show(farView(farSea("u1", {}, { crew: [mate("star", false)] }))); expect(choice()).toHaveLength(0);
    show(farView(farSea("u1", {}, { crew: [mate("star")] }))); expect(choice()[0].textContent).toContain(T.sea.byMate(ROLE_TEXT.pilot, CREW_TEXT.star.name));
    choice()[0].click(); expect(sent).toEqual([{ type: "choose", event: 0, choice: 2 }]);
  });
  it("들은 섬 이야기는 별명과 몇째 이야기인지만 말한다. 이름은 새지 않는다", () => {
    show(at("u1", 0, 0, { clue: { id: "y2", step: 2 } })); expect(text()).toContain(T.sea.got.clue("이야기y2", 2)); expect(text()).toContain(T.sea.got.clueWhere); expect(el.innerHTML).not.toContain("먼섬");
  });
  it("숨은 섬을 찾아 나선 길에는 그렇게 적혀 있고, 빈손이면 해도에 ✕를 그었다고 알린다", () => {
    const seek = { from: "z1", to: "z1", explore: [4, 2] as [number, number] };
    show(farView(farSea("", { ...seek, events: [] }))); expect(q(".hud b")[0].textContent).toBe(T.sea.seeking);
    show(at("x-land", 1, 1, { money: 125 }, seek)); expect(text()).toContain(T.sea.crossed); expect(text()).toContain(T.sea.got.money(125));
    show(at("x-land", 2, 1, {}, seek)); expect(text()).toContain(T.sea.crossedAround);
    show(at("x-land", 2, 2, {}, seek)); expect(text()).toContain(T.sea.crossedNear); expect(text()).not.toContain(T.sea.crossedAround);
  });
  it("찍은 자리에서 고르지 않고 돌아왔으면 지나친다고 하지 않는다", () => {
    show(farView(farSea("x-land", { from: "z1", to: "z1", explore: [4, 2], sailedMs: 60_000, lengthMs: 60_000 })));
    const enter = q('button[data-act="enter"]')[0].textContent; expect(enter).toContain(T.sea.passLand); expect(enter).not.toContain(T.sea.passing);
  });
  describe("고르지 않고 돌아온 탐사", () => {
    const FOUND = { state: "done" as const, choice: 1, outcome: 0, got: { found: "y1", money: 1000 } }, PAST = { state: "done" as const, choice: 1, outcome: 0 };
    const sea = (first: object, land: object, over: Partial<Game> = {}) => farView(farSea("", { from: "z1", to: "z1", explore: [3, 0], sailedMs: 60_000, lengthMs: 60_000, events: [event({ id: "v1", atMs: 1, state: "open", ...first }), event({ id: "x-land", atMs: 2, state: "open", ...land })] }, over));
    const enter = () => q('button[data-act="enter"]')[0], next = () => q("button[data-next]"), OPENED = { state: "done" as const, choice: 0, outcome: 1, got: { money: 777 } };
    beforeEach(() => { vi.useFakeTimers(); });
    afterEach(() => { vi.useRealTimers(); });
    it("앞의 일까지 남았으면 둘을 어떻게 하는지 적고, 찍은 자리의 결과를 보인 다음 바로 들어간다", () => {
      show(sea({}, {})); expect(enter().textContent).toContain(T.sea.passBoth); expect(enter().textContent).not.toContain(T.sea.passing);
      enter().click(); expect(sent).toEqual([{ type: "choose", event: 1, choice: 1 }]);
      show(sea({}, FOUND, { found: ["y1"] })); expect(text()).toContain("먼섬y1"); expect(text()).toContain(T.sea.got.money(1000)); expect(next()).toHaveLength(0); expect(q("[data-choice]")).toHaveLength(0);
      enter().click(); expect(sent).toHaveLength(1); vi.advanceTimersByTime(600); enter().click(); expect(sent.at(-1)).toEqual({ type: "enter" }); // 두 번 누른 것은 결과를 건너뛰지 않는다
    });
    it("앞의 일을 이미 골랐으면 찍은 자리만 한 바퀴 돈다", () => {
      show(sea(PAST, {})); expect(enter().textContent).toContain(T.sea.passLand); enter().click(); expect(sent).toEqual([{ type: "choose", event: 1, choice: 1 }]);
      vi.advanceTimersByTime(800); show(sea(PAST, FOUND, { found: ["y1"] })); expect(text()).toContain("먼섬y1"); // 답이 늦게 와도 온 때부터 센다
      enter().click(); expect(sent).toHaveLength(1); vi.advanceTimersByTime(600); enter().click(); expect(sent.at(-1)).toEqual({ type: "enter" });
    });
    it("번호가 뒤인 일이 먼저 끝나도 마지막에 고른 일의 결과가 보인다", () => {
      show(sea({}, {})); show(sea({}, FOUND, { found: ["y1"] })); expect(text()).toContain("먼섬y1"); next()[0].click(); expect(q("[data-choice]").length).toBeGreaterThan(0); expect(enter().textContent).toContain(T.sea.passing);
      show(sea(OPENED, FOUND, { found: ["y1"] })); expect(text()).toContain(T.sea.got.money(777)); expect(text()).not.toContain("먼섬y1");
    });
    it("해도를 보는 사이 다음 일이 열려도 읽던 결과가 먼저다. 오래 보고 오면 새 일이 먼저다", () => {
      const back = (away: number) => { const make = seaScene(); mount(make, farCatalog); show(sea({}, { state: "ahead" })); show(sea(OPENED, { state: "ahead" })); vi.advanceTimersByTime(3_000); scene.destroy(); vi.advanceTimersByTime(away); mount(make, farCatalog); show(sea(OPENED, {})); };
      back(2_000); expect(text()).toContain(T.sea.got.money(777)); expect(q("[data-choice]")).toHaveLength(0); next()[0].click(); expect(q("[data-choice]").length).toBeGreaterThan(0);
      back(60_000); expect(text()).not.toContain(T.sea.got.money(777)); expect(q("[data-choice]").length).toBeGreaterThan(0);
    });
    it("결과를 읽다가 해도를 보고 와도 그 결과가 남는다. 싸우고 온 뒤에는 지난 결과를 다시 보이지 않는다", () => {
      const make = seaScene(); mount(make, farCatalog); show(sea({}, {})); show(sea({}, FOUND, { found: ["y1"] })); mount(make, farCatalog); show(sea({}, FOUND, { found: ["y1"] })); expect(text()).toContain("먼섬y1");
      next()[0].click(); mount(make, farCatalog); show(sea({ state: "done", choice: 0, outcome: null }, FOUND, { found: ["y1"] })); expect(text()).not.toContain("먼섬y1"); expect(text()).not.toContain(T.sea.got.money(1000)); expect(enter()).toBeDefined();
    });
  });
  it("들을 섬 이야기가 남지 않았으면 이야기를 얻는다고 하지 않고, 돈으로 받은 까닭을 적는다", () => {
    const all = Object.fromEntries(farSea("").sea.discoveries.filter((d) => d.region === "far").map((d) => [d.id, 3 as const]));
    show(farView(farSea("u1"))); expect(q('[data-choice="0"]')[0].textContent).toContain(T.tag.clue);
    show(farView(farSea("u1", {}, { clues: all }))); expect(q('[data-choice="0"]')[0].textContent).not.toContain(T.tag.clue); expect(q('[data-choice="0"]')[0].textContent).toContain(T.tag.gold);
    show(at("u1", 0, 0, { money: 300 }, {}, { clues: all })); expect(text()).toContain(T.sea.got.clueKnown); show(at("u1", 0, 0, { clue: { id: "y2", step: 2 } })); expect(text()).not.toContain(T.sea.got.clueKnown);
  });
  it("숨은 곳을 다 찾은 바다에서는 찾는다고 하지 않고, 돈으로 받은 까닭을 적는다", () => {
    const near = cat.discoveries.filter((d) => d.region === undefined).map((d) => d.id).slice(0, RULES.goalFound), first = () => q('[data-choice="0"]')[0].textContent!;
    expect(near).toHaveLength(RULES.goalFound);
    show(open("h1", { found: near.slice(1) })); expect(first()).toContain("새로운 곳 찾을 확률 높음");
    show(open("h1", { found: near })); expect(first()).not.toContain("새로운 곳 찾을"); expect(first()).toContain(T.tag.gold);
    show(done("h1", 0, 0, { found: near }, { money: 60 })); expect(text()).toContain(T.sea.got.findKnown);
    show(done("h1", 0, 0, { found: near }, { found: near[0], money: 60 })); expect(text()).not.toContain(T.sea.got.findKnown);
  });
  it("보통 항해에서는 고르지 않은 사건이 남아도 바로 들어간다", () => {
    show(farView(farSea("v1", { sailedMs: 60_000, lengthMs: 60_000 }))); q('button[data-act="enter"]')[0].click(); expect(sent).toEqual([{ type: "enter" }]);
  });
  it("먼 바다의 첫 섬과 마지막 섬에는 갑판장의 말이 따로 있다", () => {
    const find = (id: string, all: string[]) => show(at("x-land", 0, 0, { found: id }, { from: "z1", to: "z1", explore: [3, 0] }, { found: all })), isles = farSea("").sea.discoveries.filter((d) => d.region === "far").map((d) => d.id);
    find("y1", ["f1", "y1"]); expect(text()).toContain(LINES.farFirst);
    find("y2", ["y1", "y2"]); expect(text()).not.toContain(LINES.farFirst); expect(text()).toContain("섬이다.");
    find(isles[5], isles); expect(text()).toContain(LINES.farAll);
  });
  it("섬을 찾으면 그 해역에서 찾은 수로 센다", () => {
    show(at("x-land", 0, 0, { found: "y1", money: 1000 }, { from: "z1", to: "z1", explore: [3, 0] }, { found: ["f1", "y1"] }));
    expect(text()).toContain("먼섬y1"); expect(text()).toContain(T.sea.foundCount(1, 6)); expect(text()).not.toContain(T.sea.crossed);
  });
  it("가장 큰 배로 바꾸면 먼 바다가 열렸다고 알리고, 누르면 그 해도를 편다", () => {
    const opened: unknown[] = []; scene = fogScene("far")({ ...env, open: (...a) => { opened.push(a); } }); el = scene.el; document.body.replaceChildren(el);
    show(portView({ grade: 3, far: "new" })); expect(text()).toContain(LINES.far); q('button[data-act="farGo"]')[0].click(); expect(sent).toEqual([{ type: "farSeen" }]); expect(opened).toEqual([["chart", "far"]]);
  });
});

describe("같은 항해에서 언어 교체", () => {
  function refresh(v: View, online = true): void {
    scene.refresh?.(v, online);
    show(v, online);
  }

  it("같은 사건의 선택 단추와 초점을 보존하며 긴 글을 남기고 지난 번호로 보낸다", () => {
    const h1 = cat.events.find((e) => e.id === "h1")!;
    const choices: Choice[] = [h1.choices[0], { ...h1.choices[1], pass: true }, { ...h1.choices[0] }];
    mount(seaScene(), { ...cat, events: [{ ...h1, choices }] });
    const v = open("h1");
    v.sea!.events[0].can = [true, true, true];
    show(v);
    const read = q("button[data-choice]")[1];
    read.focus();
    const label = "Test Choice ".repeat(16).trim();
    const copy = env.copy;
    Object.assign(env, {
      copy: { ...copy, locale: "en", cat: { ...copy.cat, events: [{ ...h1, choices: choices.map((c, i) => ({ ...c, label: i === 2 ? label : `${i}. ${c.label}` })) }] } },
      copyRevision: env.copyRevision + 1,
    });
    refresh(v);
    expect(q("button[data-choice]").map((b) => b.dataset.choice)).toEqual(["0", "2", "1"]);
    expect(document.activeElement).toBe(read);
    expect(read.querySelector("span")!.textContent).toBe(label);
    expect(sent).toEqual([]);
    read.click();
    expect(sent).toEqual([{ type: "choose", event: 0, choice: 2 }]);
  });

  it("읽던 결과와 다음 단추의 초점을 남기고 글만 바꾼다", () => {
    const h1 = cat.events.find((e) => e.id === "h1")!;
    const v = open("h1");
    v.sea!.events.push({ ...open("s1").sea!.events[0], index: 1 });
    show(v);
    const after = done("h1", 0, 0, {}, { money: 13 });
    after.sea!.events.push(v.sea!.events[1]);
    show(after);
    const next = q("button[data-next]")[0];
    next.focus();
    const copy = env.copy, result = "[0:0]";
    const events = copy.cat.events.map((e) => e.id === "h1" ? {
      ...e, choices: e.choices.map((c, i) => i === 0 ? { ...c, outcomes: c.outcomes.map((o, j) => j === 0 ? { ...o, text: result } : o) } : c),
    } : e);
    Object.assign(env, {
      copy: {
        ...copy, locale: "en", cat: { ...copy.cat, events },
        T: { ...copy.T, fight: { ...copy.T.fight, go: "[next]" }, sea: { ...copy.T.sea, got: { ...copy.T.sea.got, money: (n: number) => `[${n}]` } } },
      },
      copyRevision: env.copyRevision + 1,
    });
    refresh(after);
    expect(text()).toContain(result);
    expect(text()).toContain("[13]");
    expect(text()).not.toContain(h1.choices[0].outcomes[0].text);
    expect(q("button[data-choice]")).toHaveLength(0);
    expect(q("button[data-next]")[0]).toBe(next);
    expect(next.textContent).toBe("[next]");
    expect(document.activeElement).toBe(next);
    expect(sent).toEqual([]);
    next.click();
    expect(q("button[data-choice]")).not.toHaveLength(0);
  });

  it("항구 별칭과 화물이 바뀌어도 미방문 이름을 보이거나 보유 수를 복제하지 않는다", () => {
    const v = seaView({ goods: { salt: 1001 } }, { short: true });
    show(v);
    const pic = q("[data-todo] .pic")[0], oldCount = pic.querySelector(".count > span");
    const copy = env.copy, old = copy.cat.ports.find((p) => p.id === "p2")!;
    const hidden = "[unvisited]", alias = "Test Signal ".repeat(12).trim();
    Object.assign(env, {
      copy: {
        ...copy, locale: "en",
        cat: { ...copy.cat, ports: copy.cat.ports.map((p) => p.id === old.id ? { ...p, name: hidden, dim: alias } : p) },
        GOOD_TEXT: { ...copy.GOOD_TEXT, salt: { ...copy.GOOD_TEXT.salt, name: "[cargo]" } },
      },
      copyRevision: env.copyRevision + 1,
    });
    refresh(v);
    expect(q(".hud b")[0].textContent).toBe(T.sea.bound(alias));
    expect(el.innerHTML).not.toContain(hidden);
    expect(q("[data-todo] .pic")[0]).toBe(pic);
    expect(pic.title).toBe("[cargo]");
    expect(pic.querySelector(".count > span")).toBe(oldCount);
    expect(pic.textContent!.match(/1001/g)).toHaveLength(1);
    expect(sent).toEqual([]);
  });

  it("확률 0인 발견과 인접 결과는 예고 확률에는 없지만 기록된 번호로 읽을 수 있다", () => {
    mount(seaScene(), farCatalog);
    const explore = { from: "z1", to: "z1", explore: [3, 0] as [number, number], sailedMs: 60_000, lengthMs: 60_000 };
    const at = (data: Partial<VoyageEvent>, found: string[] = []) => makeView(
      farSea("", { ...explore, events: [event({ id: "x-land", atMs: 1000, ...data })] }, { found }),
      { cat: farCatalog, blowing: true, codex: [], notices: [], problem: null },
    );
    show(at({ state: "open" }));
    const choiceText = q("button[data-choice]").map((b) => b.textContent).join(" ");
    expect(choiceText).not.toContain(T.tag.odds("find", false));
    expect(choiceText).not.toContain(T.tag.odds("find", true));
    const near = at({ state: "done", choice: 2, outcome: 2, got: {} });
    show(near);
    expect(text()).toContain("가까이에 있다.");
    const copy = env.copy;
    const events = copy.cat.events.map((e) => e.id === "x-land" ? {
      ...e, choices: e.choices.map((c, i) => ({ ...c, outcomes: c.outcomes.map((o, j) => ({ ...o, text: `[${i}:${j}]` })) })),
    } : e);
    Object.assign(env, { copy: { ...copy, locale: "en", cat: { ...copy.cat, events } }, copyRevision: env.copyRevision + 1 });
    refresh(near);
    expect(text()).toContain("[2:2]");
    expect(text()).toContain(T.sea.crossedNear);
    const found = at({ state: "done", choice: 2, outcome: 0, got: { found: "y1" } }, ["y1", "y2"]);
    refresh(found);
    expect(text()).toContain("[2:0]");
    expect(text()).toContain("먼섬y1");
    expect(sent).toEqual([]);
  });
});

it("전투로 끝나 기록한 결과가 없는 사건은 새 언어에서도 결과를 만들지 않는다", () => {
  const id = "b-red", before = open(id);
  show(before);
  const landed = seaView({}, { sailedMs: 10 * MIN, events: [event({ id, state: "done", choice: 0, outcome: null, got: { money: 387 } })] });
  show(landed);
  const enter = q('button[data-act="enter"]')[0], copy = env.copy;
  enter.focus();
  Object.assign(env, {
    copy: { ...copy, locale: "en", LINES: { ...copy.LINES, calm: ["[calm]"] } },
    copyRevision: env.copyRevision + 1,
  });
  scene.refresh?.(landed, true);
  show(landed);
  expect(text()).toContain("[calm]");
  expect(text()).not.toContain(T.sea.got.money(387));
  expect(q("button[data-next]")).toHaveLength(0);
  expect(q('button[data-act="enter"]')[0]).toBe(enter);
  expect(document.activeElement).toBe(enter);
  expect(sent).toEqual([]);
});
