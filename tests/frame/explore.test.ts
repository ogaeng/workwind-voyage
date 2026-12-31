// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import type { Panel, Scene } from "../../frame/app";
import { namesAbove, nameWidth } from "../../frame/draw/chart";
import { chartScene } from "../../frame/scenes/chart";
import { CATALOG } from "../../shared/content";
import { LINES } from "../../shared/content/lines";
import { language } from "../../shared/generated/language";
import { addFar, addFog, makeSea } from "../../shared/game/sea";
import { makeView } from "../../shared/game/view";
import type { Action, Game, Region, View } from "../../shared/schema";
import { T } from "../../shared/text";
import { atFar, farCatalog as cat, farSea } from "../helpers/far";
import { testEnv } from "./env";

let el: HTMLElement; let scene: Scene; let opened: (Panel | null)[]; let sent: Action[]; let wanted: Region | "isles" | null;
const env = testEnv({ act: (a) => { sent.push(a); return true; }, open: (p) => { opened.push(p); }, region: () => wanted }, cat);
const open = (): void => { scene = chartScene()(env); el = scene.el; document.body.replaceChildren(el); };
beforeEach(() => { sent = []; opened = []; wanted = "isles"; open(); });
const view = (g: Game, over: Partial<View> = {}): View => ({ ...makeView(g, { cat, blowing: false, codex: [], notices: [], problem: null }), ...over });
const trip = { ms: 1_680_000, tailwindMs: 0, supply: 5 };
/** z1에 정박해 이야기를 들은 상태. */
const docked = (over: Partial<Game> = {}, port: object = {}): View => { const v = view(atFar("z1", { clues: { y1: 3, y2: 1 }, ...over })); return { ...v, port: { ...v.port!, explore: trip, ...port } }; };
const show = (v: View, online = true) => scene.update(v, online);
const q = (sel: string) => [...el.querySelectorAll<HTMLButtonElement>(sel)].filter((e) => !e.closest("[hidden]"));
const cell = (x: number, y: number) => q(`[data-cell="${x},${y}"]`)[0];
const fit = () => q("[data-cell][data-fit]").map((b) => b.dataset.cell);

it("끝 칸까지 좌표 순으로 고르고, 언어 갱신은 가로 위치와 초점을 바꾸지 않는다", () => {
  show(docked());
  const scroll = el.querySelector<HTMLElement>("[data-isles] .map-scroll")!;
  const buttons = [...scroll.querySelectorAll<HTMLButtonElement>("[data-cell]")];
  expect(buttons.map((btn) => btn.dataset.cell)).toEqual(Array.from({ length: 48 }, (_, i) => `${i % 8},${Math.floor(i / 8)}`));
  const last = cell(7, 5);
  last.click();
  last.focus();
  scroll.scrollLeft = 144;
  const copy = env.copy, changed = { ...copy, locale: "en" as const, T: { ...copy.T, isles: { ...copy.T.isles, map: "다른 지도 문구", cellLabel: (x: number, y: number, detail: string) => `${x}/${y} ${detail}` } } };
  Object.assign(env, { copy: changed, copyRevision: 1 });
  try {
    show(docked());
    expect(document.activeElement).toBe(last);
    expect(scroll.scrollLeft).toBe(144);
    expect(scroll.getAttribute("aria-label")).toBe("다른 지도 문구");
    expect(scroll.previousElementSibling!.textContent).toBe(language.en.scrollMap);
    expect(last.getAttribute("aria-pressed")).toBe("true");
    expect(last.getAttribute("aria-label")).toMatch(/^8\/6 /);
  } finally { Object.assign(env, { copy, copyRevision: 0 }); }
  expect(sent).toEqual([]);
  q('[data-act="explore"]')[0].click();
  expect(sent).toEqual([{ type: "explore", cell: [7, 5] }]);
});

it("끝 칸을 키보드로 고르면 떠나기 단추로 초점을 이어 주지만 출항하지 않는다", () => {
  show(docked());
  const last = cell(7, 5);
  last.focus();
  last.click(); // 키보드가 활성화한 기본 단추의 click과 같은 detail=0이다.
  expect(document.activeElement).toBe(q('[data-act="explore"]')[0]);
  expect(sent).toEqual([]);
});

it("지도를 미는 동안에는 선택 칸을 바꾸거나 출항하지 않는다", () => {
  show(docked());
  const first = cell(0, 0), last = cell(7, 5);
  first.click();
  last.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, clientX: 100 }));
  last.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 1, clientX: 72 }));
  last.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, pointerId: 1 }));
  last.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1, clientX: 72 }));
  expect(first.getAttribute("aria-pressed")).toBe("true");
  expect(last.getAttribute("aria-pressed")).toBe("false");
  expect(sent).toEqual([]);
  last.click();
  expect(last.getAttribute("aria-pressed")).toBe("true");
});

describe("먼 바다의 해도", () => {
  it("먼 바다에는 뱃길과 섬 찾기의 두 장이 있고 단추로 오간다. 다른 해역에는 없다", () => {
    wanted = null; open(); show(docked());
    expect(q("[data-mode]").map((b) => [b.dataset.mode, b.getAttribute("aria-pressed")])).toEqual([["ways", "true"], ["isles", "false"]]); expect(q("[data-port]")).toHaveLength(4); expect(q("[data-cell]")).toHaveLength(0);
    q('[data-mode="isles"]')[0].click(); expect(q("[data-cell]").length).toBeGreaterThan(40); expect(q("[data-port]")).toHaveLength(0);
    q('[data-region="fog"]')[0].click(); expect(q("[data-mode]")).toHaveLength(0); expect(q("[data-port]")).toHaveLength(4);
  });
  it("먼 바다를 떠나 장이 저절로 넘어가면, 사라지는 [뱃길]·[섬 찾기]에 있던 초점을 해역 단추로 옮긴다", () => {
    const sail = (sailedMs: number) => show(view(farSea("u1", { from: "z1", to: "q2", lengthMs: 1_000_000, sailedMs, events: [] })));
    wanted = null; open(); sail(200_000); const b = q('[data-mode="isles"]')[0]; b.click(); b.focus(); sail(300_000); expect(document.activeElement).toBe(b);
    sail(800_000); expect(q("[data-mode]")).toEqual([]); expect(document.activeElement).toBe(q('[data-region="fog"]')[0]);
  });
  it("해역 단추는 셋에 지도 밖의 잠긴 장이 더해지고, 다른 해역끼리 잇는 뱃길의 단추는 나오지 않는다", () => {
    wanted = "far"; open(); show(docked()); expect(q("[data-region]").map((b) => b.dataset.region)).toEqual(["near", "fog", "far", "off"]);
    expect(q("[data-exit]").map((b) => b.dataset.exit).sort()).toEqual(["z1-q2", "z3-q4"]);
  });
  it("섬 찾기를 보다가 다른 해역으로 갔어도, 먼 바다로 가는 단추는 뱃길 장의 그 항구를 열고 초점을 준다", () => {
    wanted = null; open(); show(docked());
    q('[data-mode="isles"]')[0].click(); q('[data-region="fog"]')[0].click();
    const exit = q("[data-exit]").find((b) => b.dataset.exit!.split("-")[1].startsWith("z"))!, to = exit.dataset.exit!.split("-")[1];
    exit.focus(); exit.click();
    expect(q("[data-mode]").map((b) => [b.dataset.mode, b.getAttribute("aria-pressed")])).toEqual([["ways", "true"], ["isles", "false"]]);
    expect(document.activeElement).toBe(q(`[data-port="${to}"]`)[0]);
  });
  it("한 항구에서 두 해역으로 길이 나도 단추가 따로 놓이고 저마다 제 해역으로 간다", () => {
    const v = docked(), both = { ...v, routes: [...v.routes.filter(([a, b]) => !(a.startsWith("p") && b.startsWith("q")) && !(a.startsWith("q") && b.startsWith("z")) && !(a.startsWith("z") && b.startsWith("q"))), ["p2", "q2"], ["q2", "z1"], ["q4", "z3"]] as View["routes"] };
    wanted = "fog"; open(); show(both); const exits = q("[data-exit]"); expect(exits.map((b) => b.dataset.exit).sort()).toEqual(["q2-p2", "q2-z1", "q4-z3"]);
    expect(new Set(exits.map((b) => b.style.left)).size).toBe(3);
    // 펴 둔 채로 배가 커져 길이 늘어도 겹치지 않는다.
    open(); show({ ...both, routes: both.routes.filter(([a]) => !a.startsWith("q")) }); show(both); const grown = q("[data-exit]"); expect(grown).toHaveLength(3); expect(new Set(grown.map((b) => b.style.left)).size).toBe(3);
    q('[data-exit="q2-p2"]')[0].click(); expect(q('[data-port="p2"]')).toHaveLength(1);
  });
  it("섬을 찾으러 나선 길에 열면 섬 찾기가 먼저 나오고, 찾아가는 자리와 배가 보인다", () => {
    wanted = null; open(); show(view(farSea("u1", { from: "z1", to: "z1", explore: [3, 0] })));
    expect(q("[data-target]").map((b) => b.dataset.cell)).toEqual(["3,0"]); expect(q("[data-ship]")).toHaveLength(1);
    cell(3, 0).click(); expect(el.textContent).toContain(T.isles.seeking); expect(q('[data-act="explore"]')).toHaveLength(0);
    const boat = q("[data-ship]")[0];
    scene.progress!(view(farSea("u1", { from: "z1", to: "z1", explore: [3, 0], sailedMs: 840_000 })));
    expect(parseFloat(boat.style.left)).toBeCloseTo(43.75);
    const chosen = cell(3, 0);
    chosen.focus();
    const paper = el.querySelector("[data-isles] canvas")!;
    for (const pressed of ["true", "false"]) {
      if (pressed === "false") chosen.click();
      expect(chosen.getAttribute("aria-pressed")).toBe(pressed);
      paper.dispatchEvent(new Event("contextrestored"));
      expect(document.activeElement).toBe(chosen);
      expect(chosen.getAttribute("aria-pressed")).toBe(pressed);
      expect(parseFloat(boat.style.left)).toBeCloseTo(43.75);
    }
  });
});
describe("섬 찾기 해도의 이름", () => {
  it("가장 좁은 화면에서도 항구 이름끼리 겹치지 않는다", () => {
    const CELL = 44;
    for (let seed = 1; seed <= 400; seed += 1) {
      const ports = addFar(addFog(makeSea(seed, CATALOG, []), seed, CATALOG, []), seed, CATALOG, []).ports.filter((p) => p.region === "far").map((p) => ({ id: p.id, cell: p.cell, name: CATALOG.ports.find((t) => t.id === p.id)!.dim }));
      expect(ports).toHaveLength(4); const above = namesAbove(ports, CELL);
      const box = ports.map((p) => { const w = nameWidth(p.name); return { line: p.cell[1] + (above.has(p.id) ? 0 : 1), w, x: Math.min(8 * CELL - w / 2, Math.max(w / 2, (p.cell[0] + 0.5) * CELL)) }; });
      for (const [i, a] of box.entries()) for (const b of box.slice(i + 1)) if (a.line === b.line) expect(Math.abs(a.x - b.x), `${seed}`).toBeGreaterThanOrEqual((a.w + b.w) / 2);
    }
  });
});

describe("섬 찾기", () => {
  it("칸마다 단추가 있고 항구가 있는 칸만 빠진다. 무슨 표시인지, 뒤졌는지, 찾은 섬인지 화면을 읽는 기기에도 들린다", () => {
    show(docked({ tried: [[5, 1]], found: ["y1"] })); expect(q("[data-cell]")).toHaveLength(44); expect(cell(1, 1)).toBeUndefined();
    expect(cell(4, 2).getAttribute("aria-label")).toBe(`가로 5, 세로 3 · ${T.isles.near(T.isles.mark.whirl)}`);
    expect(cell(5, 1).getAttribute("aria-label")).toBe("가로 6, 세로 2 · 이미 살펴본 자리입니다");
    expect(cell(3, 0).getAttribute("aria-label")).toContain(T.isles.isle("먼섬y1")); expect(cell(5, 0).getAttribute("aria-label")).toContain(T.isles.bare);
  });
  it("가장 많이 들은 이야기가 먼저 펴져 맞는 칸이 밝다. 다른 이야기를 누르면 바뀌고 다시 누르면 꺼진다", () => {
    show(docked()); expect(q('[data-clue="y1"]')[0].getAttribute("aria-pressed")).toBe("true"); expect(fit()).toEqual(["3,0"]);
    q('[data-clue="y2"]')[0].click(); expect(fit()).toContain("4,2"); expect(fit().length).toBeGreaterThan(5); expect(fit()).not.toContain("6,1");
    q('[data-clue="y2"]')[0].click(); expect(fit()).toEqual([]);
  });
  it("이미 뒤진 칸은 맞는 자리로 치지 않는다", () => {
    show(docked({ clues: { y2: 1 } })); const all = fit().length; show(docked({ clues: { y2: 1 }, tried: [[4, 2], [5, 2]] })); expect(fit()).toHaveLength(all - 2);
    expect(q('[data-clue="y2"]')[0].textContent).toContain(T.isles.fit(all - 2));
  });
  it("들은 만큼만 보인다. 못 들은 섬은 몇 곳인지만 말하고 이름과 별명이 새지 않는다", () => {
    show(docked()); const one = q('[data-clue="y1"]')[0].textContent!, two = q('[data-clue="y2"]')[0].textContent!;
    for (const s of ["이야기y1", T.isles.dir("먼z1", T.isles.side.ne), T.isles.dist("먼z1", 0), T.isles.near(T.isles.mark.birds), T.isles.steps(3)]) expect(one).toContain(s);
    expect(two).toContain(T.isles.steps(1)); expect(two).not.toContain(T.isles.near(T.isles.mark.whirl));
    expect(el.textContent).toContain(T.isles.left(4)); expect(el.innerHTML).not.toContain("이야기y3"); expect(el.innerHTML).not.toContain("먼섬y");
  });
  it("칸을 골라 떠나면 해도를 닫는다. 시간과 보급, 맞는 이야기가 함께 보인다", () => {
    show(docked()); cell(3, 0).click(); const go = q('[data-act="explore"]')[0];
    for (const s of [T.isles.match("이야기y1"), T.port.minutes(28), T.port.useSupply(5), T.isles.back]) expect(el.textContent).toContain(s);
    go.click(); expect(sent).toEqual([{ type: "explore", cell: [3, 0] }]); expect(opened).toEqual([null]);
    show(docked(), false); expect(q('[data-act="explore"]')[0].disabled).toBe(true);
  });
  it("칸을 고르면 작은 화면에서도 떠나기 단추가 보이게 필요한 만큼만 내린다. 고른 칸을 풀면 내리지 않는다", () => {
    const seen: [Element, unknown][] = [], was = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element, o?: unknown) { seen.push([this, o]); };
    try {
      show(docked()); cell(3, 0).click();
      expect(seen).toEqual([[q('[data-act="explore"]')[0], { block: "nearest" }]]);
      seen.length = 0; cell(3, 0).click(); expect(seen).toEqual([]);
    } finally { Element.prototype.scrollIntoView = was; }
  });
  it("섬을 모두 찾았으면 떠나라거나 이야기를 들으라고 하지 않는다", () => {
    const g = atFar("z1", { clues: {} }), all = g.sea.discoveries.filter((d) => d.region === "far").map((d) => d.id); show(view({ ...g, found: all }));
    expect(el.textContent).toContain(LINES.farAll); expect(el.textContent).toContain(T.isles.found(6, 6)); cell(4, 2).click();
    for (const s of [LINES.guess, T.isles.notHere, T.isles.none, T.isles.heard]) expect(q("p, h3").map((e) => e.textContent)).not.toContain(s); expect(q('[data-act="explore"]')).toHaveLength(0);
  });
  it("뒤진 칸이나 찾은 섬으로는 떠날 수 없다. 먼 바다의 항구가 아니면 까닭을 말한다", () => {
    show(docked({ tried: [[5, 1]], found: ["y1"] })); for (const [x, y] of [[5, 1], [3, 0]] as const) { cell(x, y).click(); expect(q('[data-act="explore"]')).toHaveLength(0); }
    show(docked({}, { explore: null })); cell(4, 2).click(); expect(q('[data-act="explore"]')).toHaveLength(0); expect(el.textContent).toContain(T.isles.notHere);
  });
  it("보급품이 모자라면 떠나기 전에 알린다. 선원이 타면 사기도 떨어질 수 있다고 한다", () => {
    const alone = { ...docked({ supply: 3 }), crew: [] }; show(alone); cell(4, 2).click(); expect(el.textContent).toContain(T.port.noSupply);
    show({ ...alone, crew: [{ id: "star", aboard: true, mood: 3, sailed: 0, tale: 0 }] }); expect(el.textContent).toContain(T.port.noSupplyCrew);
  });
  it("이야기를 하나도 못 들었으면 어디서 듣는지 말하고, 감으로도 떠날 수 있다", () => {
    show(docked({ clues: {} })); expect(el.textContent).toContain(T.isles.none); expect(el.textContent).toContain(LINES.guess); expect(fit()).toEqual([]);
    cell(5, 0).click(); expect(q('[data-act="explore"]')).toHaveLength(1);
  });
  it("찾은 섬은 이름과 수를 말하고, 그 이야기는 목록에서 빠진다", () => {
    show(docked()); show(docked({ found: ["y1"] })); expect(el.textContent).toContain(T.isles.found(1, 6)); expect(el.textContent).toContain("먼섬y1"); expect(q("[data-clue]").map((b) => b.dataset.clue)).toEqual(["y2"]);
  });
});
