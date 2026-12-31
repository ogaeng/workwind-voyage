// @vitest-environment happy-dom
import { beforeEach, expect, it, onTestFinished, vi } from "vitest";
import type { Panel, Scene } from "../../frame/app";
import { holdScene } from "../../frame/scenes/hold";
import { sayBox } from "../../frame/scenes/bits";
import { CREW_TEXT, SKILL_TEXT } from "../../shared/content/crew";
import { DYE_TEXT, GOOD_TEXT, PART_TEXT, SHIP_TEXT } from "../../shared/content/things";
import { CREW, RULES } from "../../shared/game/rules";
import type { GoodId, Job, View } from "../../shared/schema";
import { T } from "../../shared/text";
import { testCatalog as cat } from "../helpers/catalog";
import { portView, seaView } from "../helpers/view";
import { fakeCanvas, nextFrame } from "./fake-canvas";
import { testEnv } from "./env";

let el: HTMLElement; let scene: Scene; let opened: (Panel | null)[]; let arts: string[];
const env = testEnv({
  act: () => { throw new Error("창고는 행동을 보내지 않는다"); }, open: (p) => { opened.push(p); },
  art: (name) => { if (!arts.includes(name)) return null; const im = new Image(); im.src = `data:image/webp;base64,${btoa(name)}`; return im; },
}, cat);
beforeEach(() => { opened = []; arts = []; scene = holdScene()(env); el = scene.el; document.body.replaceChildren(el); });
const show = (v: View) => scene.update({ ...v, ports: v.ports.map((p) => ({ ...p, known: true })) }, true);

it("같은 상태에서 문구를 바꿔도 열린 탭·초점·그림 칸을 유지한다", () => {
  const v = portView({ goods: { salt: 2 } }), copy = env.copy;
  show(v);
  const tab = el.querySelector<HTMLButtonElement>('[data-part="hold"]')!;
  const body = el.querySelector<HTMLElement>(".body")!;
  const crate = el.querySelector(".crates > i");
  tab.focus();
  body.scrollTop = 60;
  Object.assign(env, { copy: { ...copy, T: { ...copy.T, ship: { ...copy.T.ship, tabs: { ...copy.T.ship.tabs, hold: "다른 탭 문구" } } } }, copyRevision: 1 });
  try {
    show(v);
    expect(tab.textContent).toBe("다른 탭 문구");
    expect(tab.getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(tab);
    expect(body.scrollTop).toBe(60);
    expect(el.querySelector(".crates > i")).toBe(crate);
  } finally { Object.assign(env, { copy, copyRevision: 0 }); }
});

it("언어가 바뀌어도 기존 대사의 움직임을 다시 시작하지 않는다", () => {
  vi.useFakeTimers();
  onTestFinished(() => { vi.useRealTimers(); });
  const art = new Image(), dialogEnv = testEnv({ art: () => art }), line = sayBox(dialogEnv);
  line.set("face", "선원", "기존 대사");
  const face = line.el.querySelector("img")!;
  expect(face.classList.contains("talk")).toBe(true);
  vi.runAllTimers();
  Object.assign(dialogEnv, { copyRevision: 1 });
  line.set("face", "선원", "바뀐 문구");
  expect(line.el.lastElementChild!.textContent).toContain("바뀐 문구");
  expect(face.classList.contains("talk")).toBe(false);
  line.set("face", "선원", "새 대사");
  expect(face.classList.contains("talk")).toBe(true);
});
const rows = () => [...el.querySelectorAll<HTMLElement>(".stow")].map((e) => e.textContent!);
const cells = (sel = "") => el.querySelectorAll(`.crates > i${sel}`).length;
const job = (over: Partial<Job>): Job => ({ id: "j", text: "c1", kind: "carry", foe: null, from: "p1", to: "p2", good: null, count: 0, cells: 0, pay: 90, gift: null, ...over } as Job);
const memo = (n: number, sell: Partial<Record<GoodId, number>>) => ({ n, sell }) as View["ports"][number]["memo"];

it("칸 하나가 네모 하나다. 물건, 맡은 짐, 보급품이 차지한 칸과 빈칸이 창고 칸 수와 맞는다", () => {
  const g = { goods: { salt: 3, glass: 1 }, supply: 2, jobs: [job({ cells: 2 })] };
  for (const v of [portView({}, g), seaView({}, {}), portView({}, { ...g, supply: 0, jobs: [] })]) {
    show(v); expect(cells()).toBe(v.cells.max); expect(cells("[data-free]")).toBe(v.cells.max - v.cells.used);
  }
  show(portView({}, g)); expect(cells("[data-job]")).toBe(2); expect(el.textContent).toContain(T.hold.room(8, 12, 4));
});
it("물건마다 몇 개인지, 의뢰에 몇 개 필요한지, 어디서 가장 비싸게 봤는지 알려 준다", () => {
  const v = portView({ arrivals: 5 }, { goods: { salt: 3, glass: 1 }, jobs: [job({ kind: "fetch", good: "salt", count: 2, to: "p1" })] });
  show({ ...v, ports: v.ports.map((p) => p.id === "p2" ? { ...p, memo: memo(4, { salt: 20 }) } : p.id === "p3" ? { ...p, memo: memo(2, { salt: 31 }) } : p) });
  expect(rows()[0]).toContain(GOOD_TEXT.salt.name); expect(rows()[0]).toContain(T.port.pieces(3)); expect(rows()[0]).toContain(T.port.need(2, 3));
  expect(rows()[0]).toContain(T.port.seenAt("항구삼", 31, 3)); expect(rows()[1]).toContain(T.hold.unknown);
});
it("펴 둔 채 다른 창에서 의뢰를 맡거나 삯이 바뀌어도 따라 바뀐다", () => {
  const g = { goods: { salt: 3 }, jobs: [job({ cells: 2 })] }; show(portView({}, g)); expect(rows()[0]).not.toContain(T.port.need(2, 3));
  show(portView({}, { ...g, jobs: [job({ cells: 2 }), job({ id: "k", kind: "fetch", good: "salt", count: 2 })] })); expect(rows()[0]).toContain(T.port.need(2, 3));
  show(portView({}, g)); show(portView({}, { ...g, jobs: [job({ cells: 2, pay: 99 })] })); expect(rows().join()).toContain(T.port.pay(99));
});
it("바다에서도 떠나온 항구까지 다 견주어 알려 준다", () => {
  const v = seaView({ arrivals: 1 }, {});
  show({ ...v, goods: { tea: 2 }, ports: v.ports.map((p) => p.id === "p1" ? { ...p, memo: memo(1, { tea: 44 }) } : p) });
  expect(rows()[0]).toContain(T.port.seenAt("항구일", 44, 0));
});
it("맡은 짐은 어디로 가는지와 삯, 차지한 칸을 보인다. 자리를 안 쓰는 부탁은 없다", () => {
  show(portView({}, { jobs: [job({ cells: 2 }), job({ id: "k", kind: "hunt", to: "p3" })], errand: job({ id: "e", kind: "errand", text: "errand", to: "p4", cells: 1, pay: 0 }) }));
  const all = rows(); expect(all).toHaveLength(3); // 짐, 심부름, 보급품
  for (const s of [T.hold.to("항구이"), T.port.pay(90), T.hold.cells(2)]) expect(all[0]).toContain(s);
  for (const s of [T.hold.to("항구사"), T.hold.errand, T.hold.cells(1)]) expect(all[1]).toContain(s);
});
it("없는 짐은 줄을 만들지 않는다. 보급품 0개는 보이고 새 수량도 한 번만 읽힌다", () => {
  const amounts = () => [...el.querySelectorAll(".stow")].map((e) => [e.querySelector(".mid > span")!.textContent, e.querySelector(":scope > b")!.textContent]);
  show(portView({}, { supply: 0, goods: { salt: 0 } }));
  expect(el.textContent).toContain(T.hold.none);
  expect(rows()).toEqual(["보급품0개"]);
  show(portView({ revision: 2 }, { supply: 2, goods: { salt: 4 } }));
  expect(amounts()).toEqual([["소금", "4개"], ["보급품", "2개"]]);
  expect(el.querySelectorAll(".stow .count:not([hidden])")).toHaveLength(0);
  expect(el.querySelector(".crates")!.getAttribute("aria-hidden")).toBe("true");
});
it("그림이 나중에 와도 칸과 줄이 바뀐다. 닫을 수 있다", () => {
  const v = portView({}, { goods: { salt: 2 } }); show(v); expect(cells(" img")).toBe(0);
  arts = ["good-salt"]; show(v); expect(cells(" img")).toBe(2);
  el.querySelector<HTMLButtonElement>('[data-act="back"]')!.click(); expect(opened).toEqual([null]);
});

const visible = (sel: string) => [...el.querySelectorAll<HTMLElement>(sel)].filter((e) => !e.closest("[hidden]"));
const part = (name: "hold" | "crew" | "ship") => visible(`button[data-part="${name}"]`)[0].click();
const seen = () => visible(".body *").flatMap((e) => [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent)).join(" "); // 보이는 글만
const mate = (over: object) => ({ id: "boom", mood: 3, aboard: true, tale: 0, ...over }) as View["crew"][number];
it("늘 창고가 먼저 열리고, 칸을 눌러 선원과 배를 본다. 바다에서도 같다", () => {
  for (const v of [portView(), seaView()]) {
    scene = holdScene()(env); el = scene.el; document.body.replaceChildren(el); show(v);
    expect(visible(".crates")).toHaveLength(1); expect(visible("h2")[0].textContent).toBe(T.ship.title); part("crew"); expect(visible(".crates")).toHaveLength(0); part("ship"); expect(seen()).toContain(T.port.hull(v.hull, RULES.hullMax));
    show({ ...v, revision: 9 }); expect(visible(".crates")).toHaveLength(0); // 보던 칸이 남는다
  }
});
it("선원: 탄 사람의 이름과 재주와 사기, 사연을 어디까지 들었는지 보인다. 내린 사람은 빠진다", () => {
  show(portView({ grade: 2, crew: [mate({}), mate({ id: "star", aboard: false }), mate({ id: "needle", mood: 0, tale: 1 })] })); part("crew");
  expect(seen()).toContain(T.port.crew.ours(2)); for (const s of [CREW_TEXT.boom.name, SKILL_TEXT[CREW.boom.skill], CREW_TEXT.needle.name, T.ship.tales(1, RULES.tale.at.length), T.ship.crewLow]) expect(seen()).toContain(s);
  expect(seen()).not.toContain(CREW_TEXT.star.name); expect(visible('button[data-part="crew"] .bang')).toHaveLength(1);
  show(portView({ grade: 2, crew: [mate({})] })); expect(seen()).not.toContain(CREW_TEXT.needle.name); expect(seen()).not.toContain(T.ship.crewLow); expect(visible('button[data-part="crew"] .bang')).toHaveLength(0);
});
it("탄 선원이 없으면 어떻게 태우는지 말한다. 처음 배에서는 아직 태울 수 없다고 한다", () => {
  show(portView()); part("crew"); expect(seen()).toContain(T.ship.crewLater); show(portView({ grade: 2 })); expect(seen()).toContain(T.ship.crewNone); expect(seen()).not.toContain(T.ship.crewLater);
});
it("처음 배는 큰 배의 이름으로 부르지 않는다", () => {
  show(portView({ grade: 1 })); part("ship"); expect(seen()).toContain(T.ship.first); expect(seen()).not.toContain(SHIP_TEXT.plain.name);
  show(portView({ grade: 2, revision: 2 })); expect(seen()).toContain(SHIP_TEXT.plain.name); expect(seen()).not.toContain(T.ship.first);
});
it("배: 선체와 종류, 단 부품 네 가지와 특징, 돛 색, 모인 순풍이 보인다. 바꾸는 단추는 없다", () => {
  const v = portView({ grade: 2, hull: 4, tailwindMs: 90_000 }); show(v); part("ship");
  for (const s of [T.port.hull(4, RULES.hullMax), SHIP_TEXT[v.ship].name, ...Object.values(T.port.slot), ...(["sail", "hold", "plate", "gun"] as const).map((k) => PART_TEXT[v.parts[k]].name), T.port.dye.plain, T.sea.tailwind(2), T.ship.note]) expect(seen()).toContain(s);
  expect(visible('button[data-part="ship"] .bang')).toHaveLength(1); expect(visible("button:not([data-part], [data-act=back])")).toHaveLength(0);
  show({ ...v, hull: RULES.hullMax, tailwindMs: 0, dyes: { ...v.dyes, on: "tea" } }); expect(seen()).toContain(DYE_TEXT.tea.name); expect(seen()).not.toContain(T.sea.tailwind(2)); expect(visible('button[data-part="ship"] .bang')).toHaveLength(0);
});
it("마지막 복구 신호 직후에야 합성할 수 있어도 내 배의 최신 돛이 돌아온다", async () => {
  const fake = fakeCanvas(); onTestFinished(fake.restore);
  arts = ["ship-sail-plain", "ship-hold-plain"];
  show(portView()); part("ship");
  const sail = el.querySelector<HTMLCanvasElement>('[data-pic="sail"] canvas')!;
  const whole = fake.drawn.get(sail)![0] as HTMLCanvasElement;
  whole.dispatchEvent(new Event("contextlost"));
  fake.blockLayers(true);
  sail.dispatchEvent(new Event("contextrestored"));
  expect(visible('[data-pic="sail"]')).toHaveLength(0);
  const next = portView();
  arts.push("ship-sail-moon");
  show({ ...next, parts: { ...next.parts, sail: "sail-moon" } });
  whole.dispatchEvent(new Event("contextrestored"));
  fake.blockLayers(false);
  await nextFrame();
  expect(visible('[data-pic="sail"]')).toHaveLength(1);
  const restored = fake.drawn.get(sail)!.at(-1) as HTMLCanvasElement;
  expect(restored).not.toBe(whole);
  expect((fake.drawn.get(restored)?.[0] as HTMLImageElement).src).toContain(btoa("ship-sail-moon"));
});
it("배: 지금 배와 단 부품이 그림으로 보인다. 그림이 늦게 와도 나타나고, 바뀐 것만 다시 그린다", () => {
  const fake = fakeCanvas(); onTestFinished(fake.restore);
  const v = portView({ grade: 2 }), pic = (slot: string) => el.querySelector<HTMLCanvasElement>(`[data-pic="${slot}"] canvas`)!, times = (slot: string) => fake.drawn.get(pic(slot))?.length ?? 0;
  const all = ["ship", "sail", "hold", "plate", "gun"], drawn = () => visible("[data-pic]").map((e) => e.dataset.pic);
  show(v); part("ship"); expect(drawn()).toEqual(["gun"]); // 포는 그림 파일 없이 그린다
  arts = ["ship2-sail-plain", "ship2-hold-plain", "ship2-sail-moon"]; show(v); expect(drawn()).toEqual(all);
  const before = all.map(times); show({ ...v, revision: 2, money: 5 }); expect(all.map(times)).toEqual(before);
  show({ ...v, parts: { ...v.parts, sail: "sail-moon" } }); expect(all.map(times).map((n, i) => n > before[i])).toEqual([true, true, false, true, false]); // 보강 그림에는 돛 자락도 찍힌다
  const then = all.map(times); show({ ...v, parts: { ...v.parts, sail: "sail-moon", gun: "gun-star" } }); expect(all.map(times).map((n, i) => n > then[i])).toEqual([true, true, false, true, true]); // 돛과 보강 그림의 갑판에도 포가 보인다
  for (const slot of all) expect(pic(slot).getAttribute("aria-hidden")).toBe("true"); // 이름과 특징은 글로 읽힌다
  const latest = fake.drawn.get(pic("sail"))!.at(-1);
  pic("sail").dispatchEvent(new Event("contextrestored"));
  expect(fake.drawn.get(pic("sail"))!.slice(-2)).toEqual([latest, latest]);
});
