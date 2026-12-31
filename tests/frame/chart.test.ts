// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, onTestFinished } from "vitest";
import { fakeCanvas, nextFrame } from "./fake-canvas";
import type { Panel, Scene } from "../../frame/app";
import { fitChart, routeCurve } from "../../frame/draw/chart";
import { chartScene } from "../../frame/scenes/chart";
import { jobList } from "../../frame/scenes/jobs";
import { CATALOG, GOOD_TEXT } from "../../shared/content/index";
import { FACTION_TEXT, STANDING_TEXT } from "../../shared/content/crew";
import { freshGame } from "../../shared/game/act";
import { RULES } from "../../shared/game/rules";
import type { Action, Job, View } from "../../shared/schema";
import { T } from "../../shared/text";
import { testCatalog as cat } from "../helpers/catalog";
import { fogGame } from "../helpers/game";
import { makeView } from "../../shared/game/view";
import { portView, seaView } from "../helpers/view";
import { testEnv } from "./env";

let el: HTMLElement; let scene: Scene; let opened: (Panel | null)[]; let sent: Action[];
const env = testEnv({ act: (a) => { sent.push(a); return true; }, open: (p) => { opened.push(p); } }, cat);
beforeEach(() => { sent = []; opened = []; scene = chartScene()(env); el = scene.el; document.body.replaceChildren(el); });
const show = (v: View, online = true) => scene.update(v, online);
const q = (sel: string) => [...el.querySelectorAll<HTMLElement>(sel)].filter((e) => !e.closest("[hidden]"));
const text = () => el.textContent!;
const memo = (v: View): View => ({ ...v, arrivals: 3, ports: v.ports.map((p) => (p.id === "p2" ? { ...p, known: true, memo: { n: 1, sell: { salt: 25, tea: 90 } } } : p)) });

it("항구와 뱃길이 자리에 놓이고, 안 가 본 곳은 이름이 새지 않는다", () => {
  show(portView());
  expect(q("button[data-port]").map((b) => b.textContent)).toEqual(expect.arrayContaining([expect.stringContaining("항구일"), expect.stringContaining("둘째 불빛")]));
  expect(q("button[data-port]")).toHaveLength(4);
  expect(el.querySelectorAll("[data-route]")).toHaveLength(5);
  expect(text()).not.toContain("항구이");
  const left = (id: string) => parseFloat(q(`button[data-port="${id}"]`)[0].style.left);
  expect(left("p1")).toBeLessThan(left("p2")); expect(left("p2")).toBeLessThan(left("p4"));
});
it("발견물의 자리는 찾은 것도 보이지 않는다", () => { show(portView({ found: ["f1"], codex: ["f1"] })); expect(text()).not.toContain("발견"); });
it("지금 자리: 정박한 항구나, 뱃길 위의 배", () => {
  show(portView()); expect(q('button[data-port="p1"]')[0].textContent).toContain(T.chart.here);
  show(seaView()); expect(text()).not.toContain(T.chart.here); expect(q("[data-ship]")).toHaveLength(1); expect(q('button[data-port="p2"]')[0].textContent).toContain(T.chart.going);
});
it("해도에서 배 합성이 잠시 막히면 자리를 표시하고 복구 뒤 최신 배로 돌아온다", async () => {
  const fake = fakeCanvas(); onTestFinished(fake.restore);
  const image = new Image();
  let ready = false;
  scene = chartScene()({ ...env, art: name => !ready && name.startsWith("war-") ? null : image });
  el = scene.el; document.body.replaceChildren(el);
  const v = seaView({ grade: 2, ship: "war" });
  show(v);
  const boat = el.querySelector<HTMLCanvasElement>(".chart canvas[data-ship]")!;
  const source = () => fake.drawn.get(boat)!.at(-1) as HTMLCanvasElement;
  const plain = source();
  ready = true; show(v);
  const war = source();
  expect(war.width).not.toBe(plain.width);
  const port = q('button[data-port="p2"]')[0];
  port.click(); port.focus();
  const place = boat.style.cssText;
  el.querySelector(".chart canvas:not([data-ship])")!.dispatchEvent(new Event("contextrestored"));
  war.dispatchEvent(new Event("contextlost"));
  fake.blockLayers(true);
  boat.dispatchEvent(new Event("contextrestored"));
  expect(boat.hasAttribute("data-bare")).toBe(true);
  await nextFrame();
  expect(boat.hasAttribute("data-bare")).toBe(true);
  war.dispatchEvent(new Event("contextrestored"));
  fake.blockLayers(false);
  await nextFrame();
  expect(boat.hasAttribute("data-bare")).toBe(false);
  expect(source()).not.toBe(war);
  expect(source().width).toBe(war.width);
  expect(boat.style.cssText).toBe(place);
  expect(port.getAttribute("aria-pressed")).toBe("true");
  expect(document.activeElement).toBe(port);
});
it("항구를 누르면 마지막으로 본 시세와 언제 본 것인지 나온다", () => {
  show(memo(portView())); expect(text()).toContain(T.chart.pick);
  q('button[data-port="p2"]')[0].click();
  for (const s of ["항구이", T.chart.seen(2), GOOD_TEXT.salt.name, "25G", "90G"]) expect(text()).toContain(s);
  expect(q('button[data-port="p2"]')[0].getAttribute("aria-pressed")).toBe("true");
  show(memo(portView({ revision: 5 }))); expect(text()).toContain("25G");
  q('button[data-port="p3"]')[0].click(); expect(text()).toContain(T.chart.unseen); expect(text()).not.toContain("25G");
  q('button[data-port="p1"]')[0].click(); expect(text()).toContain(T.chart.noMemo);
});
it("닫기를 누르면 있던 화면으로 돌아간다", () => { show(portView()); q('button[data-act="back"]')[0].click(); expect(opened).toEqual([null]); });
it("지금 항구에서 바로 나가는 길만 밝힌다", () => {
  show(portView()); expect([...el.querySelectorAll<HTMLElement>("[data-near]")].map((e) => e.dataset.route)).toEqual(["p1-p2", "p1-p4"]);
  show(seaView()); expect(el.querySelectorAll("[data-near]")).toHaveLength(0);
});
it("뱃길은 다른 항구를 비켜 가고, 막는 것이 없으면 곧다", () => {
  const room = (c: ReturnType<typeof routeCurve>, o: [number, number]) =>
    Math.min(...Array.from({ length: 101 }, (_, i) => { const [x, y] = c.at(i / 100); return Math.hypot((x - o[0]) * 320, (y - o[1]) * 240); }));
  const clear = routeCurve([0.2, 0.5], [0.8, 0.5], [[0.5, 0.1]]);
  expect(clear.at(0.5)).toEqual([0.5, 0.5]);
  const bent = routeCurve([0.2, 0.5], [0.8, 0.5], [[0.5, 0.5]]);
  expect(room(bent, [0.5, 0.5])).toBeGreaterThan(30);
  expect(bent.at(0)[0]).toBeCloseTo(0.2, 9); expect(bent.at(1)[0]).toBeCloseTo(0.8, 9);
});
it("어느 쪽에서 가도 배가 그려진 길 위로 간다", () => {
  const cases: [[number, number], [number, number], [number, number][]][] = [[[0.2, 0.5], [0.8, 0.5], [[0.5, 0.5]]], [[0.5, 0.2], [0.5, 0.8], [[0.5, 0.5]]], [[0.7, 0.2], [0.2, 0.7], [[0.45, 0.45]]]];
  for (const [a, b, o] of cases) {
    const there = routeCurve(a, b, o), back = routeCurve(b, a, o);
    for (const t of [0.1, 0.5, 0.8]) for (const i of [0, 1]) expect(back.at(1 - t)[i]).toBeCloseTo(there.at(t)[i], 9);
  }
});

const job = (o: Partial<Job> = {}): Job => ({ id: "j1", text: "c1", kind: "carry", foe: null, from: "p1", to: "p2", good: null, count: 0, cells: 3, pay: 70, gift: null, ...o });
const pick = (id: string) => q(`button[data-port="${id}"]`)[0].click();
it("좁은 창이나 두 줄짜리 이름표에서도 항구 단추가 겹치거나 넘치지 않는다", () => {
  for (const [w, h] of [[318, 237], [310, 231], [300, 223], [234, 264], [299, 337]]) for (let seed = 1; seed <= 300; seed++) for (const region of ["near", "fog", "far"]) { // 해도는 해역마다 한 장이다
    const cells = freshGame(seed, [], { cat: CATALOG, now: 0 }).sea.ports.filter((p) => p.region === region).map((p) => p.cell), spot = fitChart(cells, w, h);
    const at = cells.map((c) => { const [x, y] = spot(c); return [x * w, y * h]; });
    for (const [i, a] of at.entries()) {
      const where = `${w} ${region} seed ${seed}`;
      expect(a[0] - 42, where).toBeGreaterThanOrEqual(0); expect(a[0] + 42, where).toBeLessThanOrEqual(w); expect(a[1] + 44, where).toBeLessThanOrEqual(h);
      for (const b of at.slice(i + 1)) expect(Math.abs(a[0] - b[0]) >= 83.5 || Math.abs(a[1] - b[1]) >= 57.5, where).toBe(true);
    }
  }
});
it("떠나지 못했으면 해도를 닫지 않는다", () => {
  const stuck = chartScene()({ ...env, act: () => false }); document.body.replaceChildren(stuck.el); stuck.update(portView(), true);
  stuck.el.querySelector<HTMLElement>('button[data-port="p2"]')!.click(); stuck.el.querySelector<HTMLElement>('button[data-act="depart"]')!.click();
  expect(opened).toEqual([]);
});
const go = () => q('button[data-act="depart"]') as HTMLButtonElement[];
const briefs = () => q(".briefs p").map((e) => e.textContent);
const facts = () => Object.fromEntries(q("[data-fact]").map((e) => [e.dataset.fact, e.textContent!]));
it("정박 중에 이어진 항구를 고르면 바로 떠나고, 해도를 닫는다", () => {
  show(portView({ jobs: [job()] })); expect(go()).toHaveLength(0);
  pick("p2"); expect(go()[0].textContent).toContain(T.port.minutes(10)); expect(briefs()).toEqual([`${T.jobs.carry} · ${T.port.won(70)}`]); expect(go()[0].textContent).not.toContain(T.jobs.carry); expect(text()).not.toContain("항구이");
  go()[0].click(); expect(sent).toEqual([{ type: "depart", to: "p2" }]); expect(opened).toEqual([null]);
});
it("항구를 고르면 작은 화면에서도 보이게 내린다. 떠날 수 있으면 떠나기 단추를, 아니면 그 항구의 이름을", () => {
  const seen: [Element, unknown][] = [], was = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (this: Element, o?: unknown) { seen.push([this, o]); };
  try {
    show(portView()); pick("p2"); expect(seen).toEqual([[go()[0], { block: "nearest" }]]);
    seen.length = 0; pick("p3"); expect(seen.map(([e, o]) => [e.tagName, e.textContent, o])).toEqual([["H3", q(".picked h3")[0].textContent, { block: "nearest" }]]);
  } finally { Element.prototype.scrollIntoView = was; }
});
it("이어지지 않은 곳, 지금 있는 곳, 바다에서는 떠나는 단추가 없다. 끊기면 막힌다", () => {
  show(portView()); pick("p3"); expect(go()).toHaveLength(0); pick("p1"); expect(go()).toHaveLength(0);
  pick("p2"); expect(go()).toHaveLength(1); show(portView(), false); expect(go()[0].disabled).toBe(true);
  show(seaView()); expect(go()).toHaveLength(0);
});
it("의뢰를 가져갈 항구에 건수가 붙고, 끝나면 사라진다", () => {
  show(portView({ jobs: [job(), job({ id: "j2" })], errand: job({ id: "e", text: "errand", kind: "errand", to: "p4" }) }));
  expect(q('button[data-port="p2"]')[0].getAttribute("aria-label")).toContain(T.chart.jobs(2));
  expect(q('button[data-port="p4"]')[0].getAttribute("aria-label")).toContain(T.chart.jobs(1));
  expect(q('button[data-port="p3"]')[0].getAttribute("aria-label")).not.toContain("의뢰");
  expect(q('button[data-port="p2"] .jobs')[0].textContent).toBe("2");
  show(portView({ revision: 3 })); expect(q('button[data-port="p2"] .jobs')).toHaveLength(0);
});
it("검수 약칭은 보이는 글에만 쓰며 미방문 항구의 실명은 읽기 이름에 넣지 않는다", () => {
  const copy = env.copy;
  const short = new Map([["ports/p2/dim", "불빛"], ["ports/p2/name", "실명약칭"]]);
  const part = chartScene()(testEnv({ copy: { ...copy, short } }));
  part.update(portView(), true);
  const btn = part.el.querySelector<HTMLButtonElement>('[data-port="p2"]')!;
  expect(btn.textContent).toBe("불빛");
  expect(btn.getAttribute("aria-label")).toBe("둘째 불빛");
});

it("펼친 의뢰의 설명과 해도 단추는 개별 동작이나 초점을 바꾸지 않고 새 글로 갱신한다", () => {
  const jobEnv = testEnv({}, cat), copy = jobEnv.copy, j = job(), links: string[] = [];
  const head = document.createElement("h2");
  const list = jobList(jobEnv, { head: () => head, map: (row) => { links.push(row.id); } });
  document.body.replaceChildren(list.el);
  const v = portView({ jobs: [j] });
  list.update(v, true);
  const fold = list.el.querySelector<HTMLButtonElement>('[data-act="job"]')!;
  fold.click();
  const map = list.el.querySelector<HTMLButtonElement>('[data-act="map"]')!;
  map.focus();
  Object.assign(jobEnv, { copy: { ...copy, T: { ...copy.T, jobs: { ...copy.T.jobs, toMap: "새 해도 문구" } }, cat: { ...copy.cat, jobs: copy.cat.jobs.map((entry) => ({ ...entry, ask: "새 의뢰 설명" })) } }, copyRevision: 1 });
  list.update(v, true);
  expect(fold.getAttribute("aria-expanded")).toBe("true");
  expect(list.el.textContent).toContain("새 의뢰 설명");
  expect(map.textContent).toBe("새 해도 문구");
  expect(document.activeElement).toBe(map);
  expect(links).toEqual([]);
  map.click();
  expect(links).toEqual([j.id]);
});

it("보급품을 더 쓰는 길에는 해도에서도 몇 개인지 적는다", () => {
  const v = makeView(fogGame({ place: { at: "port", port: "p2", bought: {}, errandTaken: false } }), { cat, blowing: false, codex: [], notices: [], problem: null });
  show(v); pick("p1"); expect(go()[0].textContent).not.toContain(T.port.useSupply(1));
  q('button[data-region="fog"]')[0].click(); pick("q1"); expect(go()[0].textContent).toContain(T.port.useSupply(2));
});
it("보급품이 없거나 선체가 많이 상했으면 떠나기 전에 여기서도 알린다", () => {
  show(portView({}, { supply: 0, hull: 3 })); pick("p2"); expect(text()).toContain(T.port.noSupply); expect(text()).toContain(T.port.wornHull);
  show(portView({ revision: 2 })); expect(text()).not.toContain(T.port.noSupply); expect(text()).not.toContain(T.port.wornHull);
  show(portView({ revision: 3, crew: [{ id: "star", aboard: true, mood: 3, sailed: 0, tale: 0 }] }, { supply: 0 })); expect(text()).toContain(T.port.noSupplyCrew);
});

const fogView = (over: Partial<View> = {}, g: Parameters<typeof fogGame>[0] = {}): View => ({ ...makeView(fogGame(g), { cat, blowing: false, codex: [], notices: [], problem: null }), ...over });
const region = () => q("button[data-region]").find((b) => b.getAttribute("aria-pressed") === "true")?.dataset.region;
const ports = () => q("button[data-port]").map((b) => b.dataset.port);
const at = (from: string, to: string, share: number) => ({ at: "sea" as const, voyage: { from, to, lengthMs: 1000, sailedMs: share * 1000, short: false, events: [], fight: null } });
describe("해역이 둘일 때", () => {
  it("작은 배면 해역 단추도, 다른 해역으로 가는 단추도 없다", () => { show(portView()); expect(q("button[data-region]")).toHaveLength(0); expect(q("button[data-exit]")).toHaveLength(0); });
  it("한 장에 한 해역만 보이고, 단추로 오간다. 배가 있는 해역이 먼저다", () => {
    show(fogView()); expect(region()).toBe("near"); expect(ports()).toEqual(["p1", "p2", "p3", "p4"]);
    q('button[data-region="fog"]')[0].click(); expect(region()).toBe("fog"); expect(ports()).toEqual(["q1", "q2", "q3", "q4"]);
    show(fogView({ revision: 3 })); expect(region()).toBe("fog"); // 새 상태가 와도 보던 장이다
    scene = chartScene()(env); el = scene.el; document.body.replaceChildren(el);
    show(fogView({}, { place: { at: "port", port: "q2", bought: {}, errandTaken: false } })); expect(region()).toBe("fog"); expect(q('button[data-port="q2"]')[0].textContent).toContain(T.chart.here);
  });
  it("안개 해역을 보여 달라고 열면 그 장이 먼저다", () => {
    scene = chartScene()({ ...env, region: () => "fog" }); el = scene.el; document.body.replaceChildren(el);
    show(fogView()); expect(region()).toBe("fog"); q('button[data-region="near"]')[0].click(); show(fogView({ revision: 3 })); expect(region()).toBe("near");
  });
  it("다른 해역으로 가는 뱃길 끝을 누르면 그 장으로 넘어가 그 항구를 고른다", () => {
    show(fogView()); const exits = q("button[data-exit]"); expect(exits.map((b) => b.dataset.exit)).toEqual(["p2-q1", "p4-q3"]); expect(exits[0].textContent).toContain(T.chart.exit.fog);
    exits[0].click(); expect(region()).toBe("fog"); expect(q('button[data-port="q1"]')[0].getAttribute("aria-pressed")).toBe("true"); expect(document.activeElement).toBe(q('button[data-port="q1"]')[0]);
    const back = q("button[data-exit]")[0];
    expect(back.textContent).toContain(T.chart.exit.near);
    expect(back.getAttribute("aria-label")).toBe(back.textContent);
  });
  it("같은 해역으로 나가는 길이 둘이면 어느 항구에서 나가는지 눈에도 보인다. 하나뿐이면 들려주기만 한다", () => {
    const v = { ...fogView(), ports: fogView().ports.map((p) => ({ ...p, known: true })) }; show(v); const seen = () => q("button[data-exit]").map((b) => [...b.childNodes].filter((n) => !(n instanceof HTMLElement && n.classList.contains("sr"))).map((n) => n.textContent).join(""));
    expect(seen()).toEqual(["항구이에서 안개 해역으로", "항구사에서 안개 해역으로"]);
    const labels = () => q("button[data-exit]").map((b) => b.getAttribute("aria-label"));
    expect(labels()).toEqual(seen());
    const twin = q('button[data-exit="p4-q3"]')[0];
    expect(twin.querySelector("small.from")!.textContent).toBe("항구사에서 ");
    twin.click();
    expect(region()).toBe("fog");
    const third = q('button[data-port="q3"]')[0];
    expect(third.getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(third);
    q('button[data-region="near"]')[0].click();

    const one = { ...v, routes: v.routes.filter(([x, y]) => `${x}-${y}` !== "p4-q3"), revision: 5 }; show(one);
    expect(seen()).toEqual(["안개 해역으로"]);
    expect(labels()).toEqual(["항구이에서 안개 해역으로"]);
    const single = q("button[data-exit]")[0];
    expect(single.querySelector("i.sr")!.textContent).toBe("항구이에서 ");
    single.click();
    expect(region()).toBe("fog");
    const first = q('button[data-port="q1"]')[0];
    expect(first.getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(first);
  });
  it("뱃길은 그 장의 것과 해역을 건너는 것만 그린다", () => {
    show(fogView()); const ids = () => [...el.querySelectorAll<HTMLElement>("[data-route]")].map((e) => e.dataset.route);
    expect(ids()).toEqual(["p1-p2", "p2-p3", "p3-p4", "p1-p4", "p2-p4", "p2-q1", "p4-q3"]);
    q('button[data-region="fog"]')[0].click(); expect(ids()).toEqual(["q1-q2", "q2-q3", "q3-q4", "q1-q4", "p2-q1", "p4-q3"]);
  });
  it("해역을 건너는 배는 절반까지 떠난 장에, 그 뒤로는 갈 장에 있고, 장도 따라 넘어간다", () => {
    show(fogView({}, { place: at("p2", "q1", 0.2) })); expect(region()).toBe("near"); expect(q("[data-ship]")).toHaveLength(1);
    const exit = q("button[data-exit]")[0];
    expect(exit.textContent).toContain(T.chart.going);
    expect(exit.getAttribute("aria-label")).toBe(exit.textContent);
    expect(exit.getAttribute("aria-label")).toMatch(/ · 가는 중$/);
    show(fogView({}, { place: at("p2", "q1", 0.7) })); expect(region()).toBe("fog"); expect(q("[data-ship]")).toHaveLength(1);
    q('button[data-region="near"]')[0].click(); expect(q("[data-ship]")).toHaveLength(0);
  });
  it("시각 보정만으로도 절반에서 장이 넘어가고 직접 고른 장은 그대로 남는다", () => {
    const sail = (share: number) => fogView({}, { place: at("p2", "q1", share) });
    show(sail(0.2));
    const boat = q("[data-ship]")[0], before = boat.style.cssText;
    scene.progress!(sail(0.499));
    expect(boat.style.cssText).not.toBe(before);
    expect(region()).toBe("near");
    scene.progress!(sail(0.5));
    expect(region()).toBe("fog");
    q('button[data-region="near"]')[0].click();
    scene.progress!(sail(0.7));
    expect(region()).toBe("near");
    expect(q("[data-ship]")).toHaveLength(0);
  });
  it("다른 장의 의뢰도 해역 단추에 건수로 보인다", () => {
    show(fogView({ jobs: [job({ to: "q3" })] })); expect(q('button[data-region="fog"]')[0].textContent).toContain(T.chart.jobs(1)); expect(q('button[data-region="near"]')[0].textContent).not.toContain("의뢰");
  });
  it("정박한 항구에서 바로 이어진 다른 해역의 항구로도 떠날 수 있다", () => {
    show(fogView({}, { place: { at: "port", port: "p2", bought: {}, errandTaken: false } })); q("button[data-exit]")[0].click();
    q('button[data-act="depart"]')[0].click(); expect(sent).toEqual([{ type: "depart", to: "q1" }]);
  });
  it("배가 해역을 넘어가 장이 바뀌면 고른 항구는 풀린다", () => {
    show(fogView({}, { place: at("p1", "q1", 0.4) })); pick("p2"); expect(text()).toContain(T.chart.unseen);
    show(fogView({}, { place: at("p1", "q1", 0.6) })); expect(region()).toBe("fog"); expect(text()).not.toContain(T.chart.unseen);
  });
  it("보던 중에 장이 저절로 넘어가면 초점을 그 해역의 단추로 옮긴다. 닫기에 있던 초점은 그대로다", () => {
    const [from, to] = ["p2", fogView().ports.find((p) => p.region === "fog")!.id], sail = (share: number) => show(fogView({}, { place: at(from, to, share) }));
    for (const spot of ['button[data-port]', '[data-act="back"]']) {
      scene = chartScene()(env); el = scene.el; document.body.replaceChildren(el);
      sail(0.2); const was = q(spot)[0]; was.focus(); sail(0.8);
      expect(document.activeElement).toBe(spot === "button[data-port]" ? q('button[data-region="fog"]')[0] : was);
    }
  });
  it("장을 넘기면 고른 항구는 풀린다", () => { show(fogView()); pick("p2"); q('button[data-region="fog"]')[0].click(); expect(text()).toContain(T.chart.pick); });
});

it("일지의 의뢰에서 보러 오면 그 항구가 있는 해역에서 갈 항구가 골라져 있다. 보는 동안 다른 곳을 고를 수 있다", () => {
  const v = makeView(fogGame(), { cat, blowing: false, codex: [], notices: [], problem: null }), far = v.ports.find((p) => p.region === "fog")!;
  const at = (port: string) => { scene = chartScene()({ ...env, spot: () => ({ port, job: "j1" }) }); el = scene.el; document.body.replaceChildren(el); show(v); };
  const on = () => q("button[data-port]").filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.dataset.port);
  at("p2"); expect(on()).toEqual(["p2"]); expect(q('button[data-region="near"]')[0].getAttribute("aria-pressed")).toBe("true");
  at(far.id); expect(on()).toEqual([far.id]); expect(q('button[data-region="fog"]')[0].getAttribute("aria-pressed")).toBe("true");
  q("button[data-port]").find((b) => b.dataset.port !== far.id)!.click(); show({ ...v, revision: 99 }); expect(on()).not.toEqual([far.id]); // 새 상태가 와도 되돌리지 않는다
  at("없는항구"); expect(on()).toEqual([]);
});

describe("고른 항구에 대해 아는 것", () => {
  const rumor = (o: Partial<View["rumors"][number]> = {}): View["rumors"][number] => ({ from: "p1", port: "p2", good: "tea", dir: "up", left: 3, teller: "t1", ...o });
  const seen = (o: Partial<View> = {}, known = true): View => { const v = portView({ grade: 2, ...o }); return { ...v, ports: v.ports.map((p) => (p.id === "p2" ? { ...p, known, owner: "lamp" as const } : p)) }; };
  it("거기로 갈 의뢰가 줄마다 보인다. 심부름과 모자란 것과 현상금도 있고, 출항 단추에는 되풀이하지 않는다", () => {
    const fetch = job({ id: "f", text: "g1", kind: "fetch", good: "rope", count: 4, cells: 0 }), hunt = job({ id: "h", kind: "hunt", foe: "red", cells: 0 });
    show(seen({ jobs: [hunt, fetch, job()], errand: job({ id: "e", text: "errand", kind: "errand", pay: 45 }), goods: { rope: 1 }, rumors: [rumor()] })); pick("p2");
    expect(briefs()).toEqual([`${T.jobs.carry} · ${T.port.won(70)}`, `${T.hold.errand} · ${T.port.won(45)}`, T.jobs.short(GOOD_TEXT.rope.name, 3), T.jobs.foe]);
    expect(go()[0].textContent).not.toContain(T.jobs.foe); expect(go()[0].textContent).not.toContain(GOOD_TEXT.tea.name);
    show(seen({ revision: 5 })); expect(briefs()).toEqual([]);
  });
  it("한 몫으로 여기 의뢰 둘을 다 건넬 수 있는 것처럼 보이지 않는다. 모자라다고 한 번 적는다", () => {
    const f = (id: string) => job({ id, text: "g1", kind: "fetch", good: "rope", count: 3, cells: 0, to: "p1" }), give = `${T.jobs.give(GOOD_TEXT.rope.name, 3)} · ${T.port.won(70)}`;
    show(seen({ jobs: [f("a"), f("b")], goods: { rope: 3 } })); pick("p1"); expect(briefs()).toEqual([give, give, T.jobs.either]);
    show(seen({ jobs: [f("a"), f("b")], goods: { rope: 6 }, revision: 5 })); expect(briefs()).toEqual([give, give]);
  });
  it("가 본 항구는 주인과 사이, 단골까지 남은 정도가 보인다", () => {
    show(seen({ rep: { blue: 0, lamp: 35, red: 0 }, log: [{ k: "voyage", from: "p1", to: "p2", events: [], n: 2, at: 1 }, { k: "voyage", from: "p1", to: "p2", events: [], n: 4, at: 2 }] })); pick("p2");
    expect(facts().owner).toContain(FACTION_TEXT.lamp.name); expect(facts().owner).toContain(STANDING_TEXT.warm);
    expect(facts().bond).toContain(T.port.bondLeft(T.port.bond[1], RULES.bond.steps[0] - 2 * RULES.bond.visit, RULES.bond.visit, RULES.bond.job)); expect(facts().invest).toBeUndefined();
    show(seen({ revision: 5, bonds: { p2: 7 } })); expect(facts().bond).toContain(T.port.bond[1]); expect(facts().bond).toContain(T.port.bondLeft(T.port.bond[2], RULES.bond.steps[1] - 7, RULES.bond.visit, RULES.bond.job));
    show(seen({ revision: 6, bonds: { p2: 40 } })); expect(facts().bond).toContain(T.port.bond[2]); expect(facts().bond).not.toContain("남음");
    show(seen({ revision: 7, log: [{ k: "voyage", from: "p1", to: "p2", events: [], n: 2, at: 1 }, ...[1, 2, 3].map((i) => ({ k: "job" as const, text: "c1", to: "p2", pay: 9, n: 2, at: i }))] })); expect(facts().bond).toContain(T.port.bondAgain);
  });
  it("작은 배에서는 주인을 말하지 않는다. 투자한 곳은 몇 단계인지 보인다", () => {
    show(seen({ grade: 1 })); pick("p2"); expect(facts().owner).toBeUndefined(); expect(facts().bond).toBeDefined();
    show(seen({ grade: 3, invested: { p2: 2 } })); expect(facts().invest).toContain(T.port.invest.step(2));
  });
  it("가 보지 않은 항구는 들은 소문만 보인다. 소문이 지나가면 사라진다", () => {
    show(seen({ rumors: [rumor(), rumor({ port: "p3", good: "oil" }), rumor({ good: "salt", dir: "down", left: 1 })], invested: { p2: 1 }, bonds: { p2: 9 } }, false)); pick("p2");
    expect(Object.keys(facts())).toEqual(["rumor"]); const said = q('[data-fact="rumor"]').map((e) => e.textContent!); expect(said).toHaveLength(2);
    for (const s of [GOOD_TEXT.tea.name, "▲", T.port.rumorLeft(3)]) expect(said[0]).toContain(s); for (const s of [GOOD_TEXT.salt.name, "▼", T.port.rumorLeft(1)]) expect(said[1]).toContain(s);
    expect(text()).not.toContain(FACTION_TEXT.lamp.name); expect(text()).not.toContain("항구이"); show(seen({ revision: 5 }, false)); expect(q("[data-fact]")).toHaveLength(0);
  });
  it("바다에서 고르거나 지금 정박한 항구를 골라도 보인다", () => {
    const v = seaView({ grade: 2, jobs: [job()] }); show({ ...v, ports: v.ports.map((p) => ({ ...p, known: true })) }); pick("p2"); expect(briefs()).toHaveLength(1); expect(facts().bond).toBeDefined();
    show(portView({ jobs: [job({ kind: "fetch", good: "rope", count: 2, cells: 0, to: "p1" })], goods: { rope: 2 }, revision: 5 })); pick("p1"); expect(briefs()).toEqual([`${T.jobs.give(GOOD_TEXT.rope.name, 2)} · ${T.port.won(70)}`]); expect(facts().bond).toBeDefined();
  });
});
