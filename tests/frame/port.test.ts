// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env, Panel, Scene } from "../../frame/app";
import type { Copy } from "../../frame/copy";
import { portScene } from "../../frame/scenes/port";
import { gainCount } from "../../shared/game/hints";
import { CREW_TEXT, FACTION_TEXT, ROLE_TEXT, SKILL_TEXT, STANDING_TEXT, TRIP_TEXT } from "../../shared/content/crew";
import { DYE_TEXT, GOOD_TEXT, LINES, PART_TEXT, SHIP_TEXT, TIPS } from "../../shared/content/index";
import { FOES, RULES, TRIPS } from "../../shared/game/rules";
import type { Action, Job, View } from "../../shared/schema";
import { T } from "../../shared/text";
import { testCatalog as cat } from "../helpers/catalog";
import { fogGame } from "../helpers/game";
import { makeView } from "../../shared/game/view";
import { portView } from "../helpers/view";
import { testEnv } from "./env";

const P = T.port;
let opened: (Panel | null)[] = []; let regions: string[] = []; let sent: Action[]; let scene: Scene; let el: HTMLElement;
let env: Env, copy: Copy, copyRevision: number;
afterEach(() => scene.destroy()); // 남은 움직임이 시험이 끝난 뒤에 돌지 않게
beforeEach(() => {
  sent = []; opened = []; regions = [];
  const base = testEnv({}, cat);
  copy = base.copy; copyRevision = 0;
  env = {
    ...base,
    get copy() { return copy; },
    get copyRevision() { return copyRevision; },
    act(a) { sent.push(a); return true; },
    open(p, region) { opened.push(p); if (typeof region === "string") regions.push(region); },
  };
  scene = portScene()(env);
  el = scene.el;
  document.body.replaceChildren(el);
});
const show = (v: View, online = true) => scene.update(v, online);
const vis = (e: Element) => !e.closest("[hidden]");
const q = (sel: string, from: ParentNode = el) => [...from.querySelectorAll<HTMLButtonElement>(sel)].filter(vis);
const one = (sel: string, from: ParentNode = el) => { const all = q(sel, from); expect(all, sel).toHaveLength(1); return all[0]; };
/** 부두의 맡은 의뢰는 건넬 것이 아니면 한 줄로 묶여 있다. 묶음을 펴고, 그 의뢰의 줄을 편다. */
const spread = () => one('button[data-act="jobs"]').click();
const unfold = (id: string) => one('button[data-act="job"]', one(`[data-job="${id}"]`)).click();
const tab = (name: string) => one(`button[data-tab="${name}"]`).click();
const good = (id: string) => one(`[data-good="${id}"]`);
const text = () => q(".body, .hud").map((e) => e.textContent).join(" ");
const job = (o: Partial<Job> = {}): Job => ({ id: "j1", text: "c1", kind: "carry", foe: null, from: "p1", to: "p2", good: null, count: 0, cells: 3, pay: 70, gift: null, ...o });
const withPort = (v: View, over: Partial<NonNullable<View["port"]>>): View => ({ ...v, port: { ...v.port!, ...over } });

it("같은 항해에서 시장의 수량과 초점을 보존하고 값과 읽기 이름만 교체한다", () => {
  const v = portView({}, { money: 5_000 }), original = env.copy;
  show(v);
  const buy = one('button[data-act="buy"]', good("salt"));
  buy.click();
  const count = one('button[data-count="1"]', good("salt"));
  count.focus();
  const body = one(".body");
  body.scrollTop = 90;
  const { T, GOOD_TEXT } = original, won = (n: number) => `[${T.port.won(n)}]`;
  const market = one('button[data-tab="market"]');
  copy = {
    ...original,
    GOOD_TEXT: { ...GOOD_TEXT, salt: { ...GOOD_TEXT.salt, name: "<b>{n}$&</b>" } },
    T: { ...T, port: { ...T.port, won, buy: "BUY-FULL", tabs: { ...T.port.tabs, market: "MARKET-FULL" } } },
    short: new Map([["ui/port/buy", "BUY-SHORT"], ["ui/port/tabs/market", "MARKET-SHORT"]]),
  };
  copyRevision++;
  show(v);
  expect(document.activeElement).toBe(count);
  expect(body.scrollTop).toBe(90);
  expect(one('button[data-count="1"]', good("salt"))).toBe(count);
  expect(buy.getAttribute("aria-label")).toContain("<b>{n}$&</b>");
  expect(buy.getAttribute("aria-label")).toContain("BUY-FULL");
  expect(buy.textContent).toContain("BUY-SHORT");
  expect(count.getAttribute("aria-label")).toContain("<b>{n}$&</b>");
  expect(count.textContent).toContain("[");
  expect(good("salt").querySelector(".head b")).toBeNull();
  expect(one(".hud").textContent).toContain(won(v.money));
  expect(market.querySelector('span[aria-hidden="true"]')?.textContent).toBe("MARKET-SHORT");
  expect(market.querySelector(".sr")?.textContent).toBe("MARKET-FULL");
  expect(sent).toEqual([]);
  count.click();
  expect(sent).toEqual([{ type: "buy", good: "salt", count: 1 }]);
  copy = original;
  copyRevision++;
  show(v);
  expect(buy.textContent).toContain(P.buy);
  expect(count.getAttribute("aria-label")).toContain(GOOD_TEXT.salt.name);
});

it("언어만 바꾸면 마지막 항해의 두 번째 확인을 유지한다", () => {
  const v = portView(), last = { ms: 60_000, tailwindMs: 0, supply: 1, ok: true, needs: [], pays: { money: 1_070, goods: { salt: 2 } } };
  const final = withPort({ ...v, captain: { ...v.captain, dream: "chart" } }, { last });
  show(final);
  tab("depart");
  const go = one('button[data-act="last"]');
  go.click();
  go.focus();
  expect(go.textContent).toContain(T.last.sure);
  const { T: text } = env.copy;
  copy = { ...copy, T: { ...text, last: { ...text.last, sure: "SECOND-STEP", pays: (cost) => `COST:${cost}` } } };
  copyRevision++;
  show(final);
  expect(go.textContent).toContain("SECOND-STEP");
  expect(document.activeElement).toBe(go);
  expect(one("[data-last]").textContent).toContain("COST:");
  expect(sent).toEqual([]);
  go.click();
  expect(sent).toEqual([{ type: "last" }]);
});

it("보유 보급품은 그대로여도 마지막 항해 소모량만 달라지면 다시 확인한다", () => {
  const v = portView({ supply: 9 });
  const last = { ms: 60_000, tailwindMs: 0, supply: 3, ok: true, needs: [], pays: { money: 1_070, goods: { salt: 2 } } };
  const final = withPort({ ...v, captain: { ...v.captain, dream: "trade" } }, { last });
  show(final); tab("depart");
  const go = one('button[data-act="last"]');
  go.click();
  expect(go.textContent).toContain(T.last.sure);
  show(withPort({ ...final, revision: final.revision + 1 }, { last: { ...last, supply: 2 } }));
  expect(go.textContent).toContain(T.last.go);
  expect(go.textContent).toContain(P.useSupply(2));
  go.click();
  expect(sent).toEqual([]);
  go.click();
  expect(sent).toEqual([{ type: "last" }]);
});

describe("칸", () => {
  it("같은 번호에 다른 의뢰가 들어와도 예전 본문을 보여 주지 않는다", () => {
    const v = portView();
    show(withPort(v, { offers: [job()] }));
    tab("pier");
    expect(text()).toContain("날라 주게.");
    show(withPort(v, { offers: [job({ text: "c2", pay: 90 })] }));
    expect(text()).toContain("실어 주게.");
    expect(text()).not.toContain("날라 주게.");
    one('[data-act="accept"]').click();
    expect(sent.at(-1)).toEqual({ type: "accept", job: "j1" });
  });
  it("이 항구에서 건넬 의뢰가 있으면 부두 칸 단추에 느낌표가 붙는다", () => {
    const f = job({ text: "g1", kind: "fetch", to: "p1", good: "rope", count: 4, cells: 0 }), bang = () => q('button[data-tab="pier"] .bang');
    show(portView({ jobs: [f], goods: { rope: 3 } })); expect(bang()).toHaveLength(0); // 아직 모자라다
    show(portView({ jobs: [f], goods: { rope: 4 }, revision: 2 })); expect(bang()).toHaveLength(1); expect(bang()[0].textContent).toContain(T.jobs.alert);
    show(portView({ jobs: [{ ...f, to: "p2" }], goods: { rope: 4 }, revision: 3 })); expect(bang()).toHaveLength(0); // 다른 항구의 의뢰
    show(portView({ jobs: [], goods: { rope: 4 }, revision: 4 })); expect(bang()).toHaveLength(0); // 건넸다
  });
  it("다섯 칸이고 처음은 시장, 항구 이름과 돈과 창고가 늘 보인다", () => {
    show(portView());
    expect(q("button[data-tab]").map((b) => b.textContent)).toEqual(Object.values(P.tabs));
    expect(one('button[data-tab][aria-pressed="true"]').dataset.tab).toBe("market");
    expect(one(".hud").textContent).toContain("항구일");
    for (const s of ["120G", `${P.hold} 2/12`]) expect(one(".hud").textContent).toContain(s);
    for (const b of q("button[data-tab]")) expect(b.querySelector("canvas")!.getAttribute("aria-hidden")).toBe("true");
  });
  it("상태가 새로 와도 고른 칸과 초점과 펼친 것이 남는다", () => {
    show(portView());
    one('button[data-act="buy"]', good("salt")).click();
    const b = one('button[data-count="1"]', good("salt"));
    b.focus();
    show(portView({ blowing: true, revision: 3 }));
    expect(document.activeElement).toBe(b);
    expect(b.isConnected).toBe(true);
    tab("pier"); show(portView({ revision: 4 }));
    expect(one('button[data-tab][aria-pressed="true"]').dataset.tab).toBe("pier");
  });
  it("싣고 온 짐이 시장의 맨 위에 있고, 사고파는 동안과 해도를 보고 온 뒤에도 줄이 움직이지 않는다", () => {
    const make = portScene(), open = (v: View) => { scene.destroy(); scene = make(env); el = scene.el; document.body.replaceChildren(el); show(v); }, rows = () => q("[data-good]").map((e) => e.dataset.good!);
    open(portView({ arrivals: 4, goods: {} })); const plain = rows(), [a, b] = [plain.at(-1)!, plain[0]]; expect(plain.length).toBeGreaterThan(2);
    open(portView({ arrivals: 5, goods: { [a]: 2 } })); const now = [a, ...plain.filter((x) => x !== a)]; expect(rows()).toEqual(now);
    show(portView({ arrivals: 5, revision: 2, goods: { [b]: 1 } })); expect(rows()).toEqual(now); // 팔고 다른 것을 사도 그대로다
    open(portView({ arrivals: 5, revision: 3, goods: { [b]: 1 } })); expect(rows()).toEqual(now);
    open(portView({ arrivals: 6, goods: { [b]: 1 } })); expect(rows()[0]).toBe(b);
  });
  it("싣고 온 짐 가운데 여기가 제일 비싼 것이 먼저다", () => {
    const v = portView({ arrivals: 7 }), ids = v.port!.goods.map((g) => g.good), low = ids[0], best = ids[1];
    show({ ...v, goods: { [low]: 2, [best]: 2 }, ports: v.ports.map((p) => (p.id === "p2" ? { ...p, known: true, memo: { n: 6, sell: { [low]: 9_999, [best]: 1 } } } : { ...p, memo: null })) });
    expect(good(best).textContent).toContain(P.deal.here); expect(good(low).textContent).not.toContain(P.deal.here);
    expect(q("[data-good]").slice(0, 2).map((e) => e.dataset.good)).toEqual([best, low]);
  });
  it("싣고 온 짐 다음은 다른 항구에 팔면 남는 물건이 많이 남는 차례로 온다. 사도 줄이 움직이지 않는다", () => {
    const v = portView({ arrivals: 7, goods: {} }), ids = v.port!.goods.map((g) => g.good), buy = (id: string) => v.port!.goods.find((g) => g.good === id)!.buy;
    const [held, small, big] = [ids[0], ids[1], ids.at(-1)!]; expect(ids.length).toBeGreaterThan(3);
    const known = (goods: View["goods"], revision = 1): View => ({ ...v, revision, goods, ports: v.ports.map((p) => (p.id === "p2" ? { ...p, known: true, memo: { n: 6, sell: { [small]: buy(small) + 5, [big]: buy(big) + 60 } } } : { ...p, memo: null })) });
    show(known({ [held]: 1 }));
    const rows = () => q("[data-good]").map((e) => e.dataset.good!), want = [held, big, small, ...ids.filter((x) => ![held, small, big].includes(x))];
    expect(rows()).toEqual(want);
    show(known({ [held]: 1, [big]: 3 }, 2)); expect(rows()).toEqual(want); // 사고 나서 셈이 바뀌어도 이번 정박 동안은 그대로다
  });
  it("판 줄 위에 받은 돈이 잠깐 떠오른다. 살 때와 다른 항구에 닿았을 때는 없다", () => {
    const fly = (id: string) => good(id).querySelector(".fly")?.textContent ?? null;
    show(portView({ arrivals: 3, revision: 1 }, { goods: { salt: 5 }, money: 100 }));
    show(portView({ arrivals: 3, revision: 2 }, { goods: {}, money: 1_381 })); expect(fly("salt")).toBe(P.got(1_281));
    show(portView({ arrivals: 3, revision: 3 }, { goods: { fish: 2 }, money: 1_300 })); expect(fly("fish")).toBeNull();
    show(portView({ arrivals: 4, revision: 4 }, { goods: {}, money: 1_400 })); expect(fly("fish")).toBeNull();
  });
  it("의뢰를 건네 물건이 줄고 돈이 는 것은 판 것이 아니라 떠오르지 않는다", () => {
    const fly = (id: string) => good(id).querySelector(".fly")?.textContent ?? null, f = job({ kind: "fetch", to: "p1", good: "salt", count: 5 });
    show(portView({ arrivals: 3, revision: 1, jobs: [f] }, { goods: { salt: 5 }, money: 100 }));
    show(portView({ arrivals: 3, revision: 2, jobs: [] }, { goods: {}, money: 400 })); expect(fly("salt")).toBeNull();
  });
  it("해도를 보고 와도 보던 칸이다. 다른 항구에 들어오면 시장부터다", () => {
    const make = portScene(), open = (v: View) => { scene.destroy(); scene = make(env); el = scene.el; document.body.replaceChildren(el); show(v); return one('button[data-tab][aria-pressed="true"]').dataset.tab; };
    expect(open(portView())).toBe("market"); tab("depart"); expect(open(portView({ revision: 2 }))).toBe("depart");
    expect(open(portView({ arrivals: 9 }))).toBe("market");
  });
  it("칸을 옮기면 맨 위부터 보인다. 같은 칸을 다시 눌러도 그대로다", () => {
    show(portView()); const body = one(".body"); body.scrollTop = 90; tab("market"); expect(body.scrollTop).toBe(90); tab("yard"); expect(body.scrollTop).toBe(0);
  });
  it("모든 누를 것은 button이고 이름이 있다", () => {
    show(portView());
    for (const name of Object.keys(P.tabs)) { tab(name); for (const b of q("button")) expect(b.textContent!.trim()).not.toBe(""); expect(q("[onclick], a, [role=button]")).toHaveLength(0); }
  });
});

describe("시장", () => {
  it("물건마다 표시, 사는 값, 파는 값, 가진 수가 글자로 나온다", () => {
    const v = portView({}, { goods: { salt: 3 } });
    show(v);
    expect(q("[data-good]")).toHaveLength(6);
    const salt = good("salt").textContent!; const row = v.port!.goods.find((g) => g.good === "salt")!;
    for (const s of [GOOD_TEXT.salt.name, P.special, P.won(row.buy), P.won(row.sell), "3개 있음"]) expect(salt).toContain(s);
    expect(good("tea").textContent).toContain(P.want);
    expect(good("glass").textContent).not.toMatch(/[▲▼]/);
  });
  it("보급품 0개는 보이고 짐 0개는 숨긴다. 수가 늘면 같은 자리에 한 번만 보이고 읽힌다", () => {
    show(portView({}, { supply: 0, goods: { salt: 0 } }));
    const supply = one('[data-row="supply"] .count'), salt = good("salt").querySelector<HTMLElement>(".count")!;
    const shown = (badge: HTMLElement) => [...badge.querySelectorAll(":scope > :not(.sr)")].map((n) => n.textContent);
    expect(supply.textContent).toBe("0개 있음");
    expect(shown(supply)).toEqual(["0"]);
    expect(vis(salt)).toBe(false);
    const supplyNumber = supply.querySelector("span")!.firstChild, saltNumber = salt.querySelector("span")!.firstChild;
    show(portView({ revision: 2 }, { supply: 2, goods: { salt: 4 } }));
    expect(one('[data-row="supply"] .count').querySelector("span")!.firstChild).toBe(supplyNumber);
    expect(one('[data-good="salt"] .count').querySelector("span")!.firstChild).toBe(saltNumber);
    expect([supply.textContent, salt.textContent]).toEqual(["2개 있음", "4개 있음"]);
    expect([shown(supply), shown(salt)]).toEqual([["2"], ["4"]]);
  });
  it("다른 항구에서 본 값 가운데 가장 비싼 곳을, 몇 번 전인지와 함께 보인다. 이 항구는 뺀다", () => {
    const v = portView({ arrivals: 5 });
    v.ports = v.ports.map((p) => p.id === "p1" ? { ...p, memo: { n: 4, sell: { salt: 99 } } } : p.id === "p2" ? { ...p, known: true, memo: { n: 4, sell: { salt: 20 } } } : p.id === "p3" ? { ...p, known: true, memo: { n: 2, sell: { salt: 31 } } } : p);
    show(v);
    const buy = v.port!.goods.find((g) => g.good === "salt")!.buy;
    expect(good("salt").textContent).toContain(P.deal.gain("항구삼", 31 - buy)); expect(good("fish").textContent).toContain(P.deal.unknown);
    one('button[data-act="buy"]', good("salt")).click(); expect(good("salt").textContent).toContain(P.seenAt("항구삼", 31, 3));
  });
  it("구매를 누르면 1개, 5개, 전부가 펼쳐지고 합이 먼저 보인다", () => {
    const v = portView(); const totals = v.port!.goods.find((g) => g.good === "salt")!.buyTotals;
    show(v);
    expect(q("button[data-count]")).toHaveLength(0);
    one('button[data-act="buy"]', good("salt")).click();
    const counts = q("button[data-count]", good("salt"));
    expect(counts.map((b) => b.dataset.count)).toEqual(["1", "5", "max"]);
    const labels = ["1개", "5개", `전부 ${totals.length}개`];
    const prices = [totals[0], totals[4], totals[totals.length - 1]].map(P.won);
    expect(counts.map((b) => b.getAttribute("aria-label"))).toEqual(labels.map((label, i) => `소금 ${label} ${prices[i]}`));
    expect(counts.map((b) => b.textContent)).toEqual(labels.map((label, i) => `${label}${prices[i]}`));
    expect(sent).toEqual([]);
    counts[1].click(); counts[2].click();
    expect(sent).toEqual([{ type: "buy", good: "salt", count: 5 }, { type: "buy", good: "salt", count: totals.length }]);
  });
  it("판매도 같다. 가진 것보다 많이는 막힌다", () => {
    show(portView({}, { goods: { salt: 3 } }));
    one('button[data-act="sell"]', good("salt")).click();
    const [a, b, c] = q("button[data-count]", good("salt"));
    expect([a.disabled, b.disabled, c.disabled]).toEqual([false, true, false]);
    expect(b.getAttribute("aria-label")).toBe("소금 5개");
    expect(b.textContent).toBe("5개");
    c.focus();
    const v = portView({ revision: 2 }, { goods: { salt: 4 } });
    show(v);
    const price = P.won(v.port!.goods.find((g) => g.good === "salt")!.sellTotals[3]);
    const all = one('button[data-count="max"]', good("salt"));
    expect(document.activeElement).toBe(all);
    expect(all.getAttribute("aria-label")).toBe(`소금 전부 4개 ${price}`);
    expect(all.textContent).toBe(`전부 4개${price}`);
    all.click();
    expect(sent).toEqual([{ type: "sell", good: "salt", count: 4 }]);
  });
  it("5개 중 채비가 2개면 3개 판매는 경고하지 않고 4개 판매에만 경고한다", () => {
    const state = (reservedForJob: number, revision: number) => {
      const v = portView({ revision, jobs: [job({ kind: "fetch", good: "salt", count: reservedForJob, cells: 0 })] }, { goods: { salt: 5, fish: 1 } });
      return withPort({ ...v, captain: { ...v.captain, dream: "trade" } }, {
        last: { ms: 1, tailwindMs: 0, supply: 1, ok: true, needs: [], pays: { money: 0, goods: {} } },
      });
    };
    show(state(2, 1));
    one('button[data-act="sell"]', good("salt")).click();
    const all = one('button[data-count="max"]', good("salt")), warning = T.last.keepForLast(2);
    expect(all.textContent).toContain(P.all(3));
    expect(all.textContent).not.toContain(warning);
    all.focus();
    show(state(1, 2));
    expect(document.activeElement).toBe(all);
    expect(all.textContent).toContain(P.all(4));
    expect(all.textContent).toContain(warning);
    expect(all.getAttribute("aria-label")).toContain(warning);
    expect(good("salt").textContent).toContain(P.keep(1));
    expect(one('button[data-count="1"]', good("salt")).textContent).not.toContain(warning);
    copy = { ...copy, T: { ...copy.T, last: { ...copy.T.last, keepForLast: (n) => `RESERVE ${n}` } } };
    copyRevision++;
    show(state(1, 2));
    expect(document.activeElement).toBe(all);
    expect(all.textContent).toContain("RESERVE 2");
    all.click();
    expect(sent).toEqual([{ type: "sell", good: "salt", count: 4 }]);
  });
  it("의뢰에 쓸 물건은 줄에 알리고, 전부 팔기에서 뺀다", () => {
    const need = (count: number) => [job({ kind: "fetch", good: "salt", count, cells: 0 })];
    show(portView({ jobs: need(4) }, { goods: { salt: 7 } })); expect(good("salt").textContent).toContain(P.need(4, 7)); expect(good("fish").textContent).not.toContain("의뢰");
    one('button[data-act="sell"]', good("salt")).click(); expect(good("salt").textContent).toContain(P.keep(4));
    one('button[data-count="max"]', good("salt")).click(); expect(sent).toEqual([{ type: "sell", good: "salt", count: 3 }]);
    show(portView({ jobs: need(4), revision: 2 }, { goods: { salt: 4 } })); expect(good("salt").textContent).toContain(P.keepAll); expect(q('button[data-count="max"]', good("salt"))).toHaveLength(0);
    expect(one('button[data-count="1"]', good("salt")).disabled).toBe(false); // 마음을 바꾸면 하나씩 팔 수 있다
    one('button[data-act="buy"]', good("salt")).click(); expect(good("salt").textContent).not.toContain(P.keepAll);
  });
  it("펼치면 그 줄이 보이게 옮긴다. 접을 때는 그대로 둔다", () => {
    show(portView()); const spy = vi.spyOn(good("oil"), "scrollIntoView"), b = one('button[data-act="buy"]', good("fish")), fish = vi.spyOn(good("fish"), "scrollIntoView");
    b.click(); expect(fish).toHaveBeenCalledTimes(1); b.click(); expect(fish).toHaveBeenCalledTimes(1); expect(spy).not.toHaveBeenCalled();
  });
  it("한 번에 하나만 펼쳐지고, 다시 누르면 접힌다", () => {
    show(portView({}, { goods: { salt: 3 } }));
    one('button[data-act="buy"]', good("salt")).click(); one('button[data-act="sell"]', good("salt")).click();
    expect(q("button[data-count]")).toHaveLength(3);
    one('button[data-act="buy"]', good("fish")).click();
    expect(q("button[data-count]", good("salt"))).toHaveLength(0);
    one('button[data-act="buy"]', good("fish")).click();
    expect(q("button[data-count]")).toHaveLength(0);
  });
  it("못 사고 못 파는 까닭을 적는다", () => {
    show(portView({}, { money: 0 }));
    expect(one('button[data-act="buy"]', good("oil")).disabled).toBe(true);
    expect(good("oil").textContent).toContain(P.poor);
    show(portView({}, { goods: { fish: 10 } }));
    expect(text()).toContain(P.full);
    expect(one('button[data-act="sell"]', good("salt")).disabled).toBe(true);
  });
  it("창고가 찼는데 보급품이 세 항해 몫보다 많으면 보급품이 차지한 칸을 함께 적는다", () => {
    show(portView({}, { supply: 3, goods: { fish: 9 } })); expect(text()).toContain(P.full); expect(text()).not.toContain(P.fullSupply(3));
    show(portView({}, { supply: 10, goods: { fish: 2 } })); expect(text()).toContain(P.fullSupply(10));
  });
  it("보급품이 세 항해 몫보다 많으면 남는 것을 산 값 그대로 되팔 수 있다. 세 항해 몫은 남긴다", () => {
    const sellBtn = () => el.querySelector<HTMLButtonElement>('button[data-act="sellSupply"]')!;
    show(portView({}, { supply: 10 })); // 가까운 바다로만 이어진 항구, 한 항해에 하나
    expect(sellBtn().closest<HTMLElement>(".more")!.hidden).toBe(false);
    const amount = P.supplySell(7), price = `${P.won(7 * RULES.supplyPrice)} · ${P.supplyKeep}`;
    expect(sellBtn().getAttribute("aria-label")).toBe(`보급품 ${amount} ${price}`);
    expect(sellBtn().textContent).toBe(`${amount}${price}`);
    sellBtn().click(); expect(sent).toEqual([{ type: "sellSupply", count: 7 }]);
    show(portView({ revision: 2 }, { supply: 3 })); expect(sellBtn().closest<HTMLElement>(".more")!.hidden).toBe(true);
    show(portView({ revision: 3 }, { supply: 10 }), false); expect(sellBtn().disabled).toBe(true);
  });
  it("보급품은 하나와 다섯을 살 수 있다", () => {
    show(portView());
    const row = one('[data-row="supply"]');
    expect(row.textContent).toContain("2개 있음");
    expect(row.textContent).toContain(P.won(RULES.supplyPrice * 5));
    const buttons = q('button[data-act="supply"]', row);
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual([1, 5].map((n) => `보급품 ${n}개 ${P.won(n * RULES.supplyPrice)}`));
    expect(buttons.map((b) => b.textContent)).toEqual([1, 5].map((n) => `${n}개${P.won(n * RULES.supplyPrice)}`));
    for (const b of buttons) b.click();
    expect(sent).toEqual([{ type: "supply", count: 1 }, { type: "supply", count: 5 }]);
    show(portView({}, { goods: { salt: 9 } })); // 한 칸 남았다
    expect(q('button[data-act="supply"]', row).map((b) => b.disabled)).toEqual([false, true]);
  });
});

describe("주점", () => {
  it("그 항구 사람이 인사하고, 소문을 듣는다", () => {
    show(withPort(portView(), { canHear: true })); tab("pub");
    expect(text()).toContain("어서 오게."); expect(text()).toContain("n1");
    one('button[data-act="hear"]').click();
    expect(sent).toEqual([{ type: "hear" }]);
  });
  it("소문을 들으면 새로 붙은 쪽지가 작은 화면에서도 보이게 필요한 만큼만 내린다. 듣지 않고 바뀐 것은 내리지 않는다", () => {
    const seen: [Element, unknown][] = [], was = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element, o?: unknown) { seen.push([this, o]); };
    try {
      const old = { from: "p1", port: "p2", good: "tea" as const, dir: "up" as const, left: 4, teller: "t3" }, fresh = { ...old, good: "fish" as const, left: 5 };
      show(withPort(portView({ rumors: [old] }), { canHear: true })); tab("pub"); seen.length = 0;
      show(withPort(portView({ rumors: [{ ...old, left: 3 }] }), { canHear: true })); expect(seen).toEqual([]);
      one('button[data-act="hear"]').click();
      show(withPort(portView({ rumors: [{ ...old, left: 3 }, fresh] }), { canHear: false }));
      const notes = q(".note");
      expect(seen).toEqual([[notes[1], { block: "nearest" }]]);
      seen.length = 0; show(withPort(portView({ rumors: [{ ...old, left: 2 }, fresh] }), { canHear: false })); expect(seen).toEqual([]);
    } finally { Element.prototype.scrollIntoView = was; }
  });
  it("들을 것이 없으면 그렇게 말한다", () => {
    show(withPort(portView(), { canHear: false })); tab("pub");
    expect(q('button[data-act="hear"]')).toHaveLength(0);
    expect(text()).toContain(LINES.idlePub);
  });
  it("들은 소문에는 전한 사람의 말이 붙고, 안 가 본 항구는 이름이 새지 않는다", () => {
    show(portView({ rumors: [{ from: "p1", port: "p2", good: "tea", dir: "up", left: 4, teller: "t3" }] })); tab("pub");
    expect(text()).toContain(P.rumor("둘째 불빛", GOOD_TEXT.tea.name, true)); expect(text()).toContain(P.rumorLeft(4));
    expect(text()).toContain("허풍"); expect(text()).toContain("내가 봤다니까!");
    expect(text()).not.toContain("항구이");
  });
});

describe("부두", () => {
  it("의뢰의 부탁, 갈 곳, 칸, 삯, 덤을 보고 맡는다", () => {
    show(withPort(portView(), { offers: [job({ gift: { kind: "money", size: "m" } }), job({ id: "j2", text: "g1", kind: "fetch", to: "p1", good: "rope", count: 4, cells: 0, pay: 200 })] })); tab("pier");
    for (const s of ["날라 주게.", P.carry("둘째 불빛", 3), P.near, P.pay(70), P.giftMoney(60), P.fetchJob("항구일", GOOD_TEXT.rope.name, 4), P.pay(200)]) expect(text()).toContain(s);
    one('[data-job="j2"] button[data-act="accept"]').click();
    expect(sent).toEqual([{ type: "accept", job: "j2" }]);
  });
  it("태운 선원 덕에 삯이 달라지면 적힌 삯도 따라 바뀐다", () => {
    const mine = job({ id: "m1", pay: 100 });
    show(withPort(portView({ jobs: [mine] }), { offers: [job({ pay: 200 })] })); tab("pier"); spread();
    show(withPort(portView({ jobs: [{ ...mine, pay: 110 }] }), { offers: [job({ pay: 220 })] }));
    expect(one('[data-job="j1"]').textContent).toContain(P.pay(220)); expect(one('[data-job="m1"]').textContent).toContain(P.won(110)); expect(text()).not.toContain(P.pay(200));
  });
  it("맡은 의뢰의 묶음이나 한 줄을 눌러 펼치면 작은 화면에서도 보이게 필요한 만큼만 내린다. 접을 때는 내리지 않는다", () => {
    const seen: [Element, unknown][] = [], was = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element, o?: unknown) { seen.push([this, o]); };
    try {
      const f = job({ text: "g1", kind: "fetch", to: "p1", good: "rope", count: 4 });
      show(withPort(portView({ jobs: [job({ id: "a" }), f], goods: { rope: 1 } }), { offers: [job({ id: "o1" })] })); tab("pier"); seen.length = 0;
      spread(); expect(seen).toEqual([[one('[data-job="a"]'), { block: "nearest" }]]);
      seen.length = 0; unfold("j1"); expect(seen).toEqual([[one('[data-job="j1"]'), { block: "nearest" }]]);
      seen.length = 0; unfold("j1"); spread(); expect(seen).toEqual([]);
    } finally { Element.prototype.scrollIntoView = was; }
  });
  it("세 개를 맡았거나 칸이 모자라면 막고 까닭을 적는다", () => {
    show(withPort(portView({ jobs: [job({ id: "a" }), job({ id: "b" }), job({ id: "c" })] }), { offers: [job()] })); tab("pier");
    expect(one('[data-job="j1"] button').disabled).toBe(true); expect(text()).toContain(P.jobsFull);
    show(withPort(portView({ cells: { used: 11, max: 12 } }), { offers: [job()] }));
    expect(one('[data-job="j1"] button').disabled).toBe(true); expect(text()).toContain(P.noRoom(3));
  });
  it("맡은 의뢰가 맨 위에 있고, 지금 건넬 것만 줄로 보인다. 나머지는 한 줄로 묶인다", () => {
    const f = job({ text: "g1", kind: "fetch", to: "p1", good: "rope", count: 4 }), group = () => one('button[data-act="jobs"]'), mine = () => q("[data-job]").map((e) => e.dataset.job), offers = { errand: null, offers: [job({ id: "o1" })] };
    show(withPort(portView(), offers)); tab("pier"); expect(q('button[data-act="jobs"]')).toHaveLength(0);
    show(withPort(portView({ jobs: [job({ id: "a" }), f], goods: { rope: 1 } }), offers));
    expect(mine()).toEqual(["o1"]); expect(group().textContent).toContain(`맡은 의뢰 2/3 · ${GOOD_TEXT.rope.name} 1/4 외 1건`); expect(q('button[data-act="hand"]')).toHaveLength(0);
    const e = job({ id: "e", text: "errand", kind: "errand", cells: 4, pay: 45 }), num = (n: number) => `맡은 의뢰 ${n}/3 · `; // 심부름은 세 개까지 맡는 의뢰에 들지 않는다. 함께 세면 "2/3 … 외 2건"이 된다
    show(withPort(portView({ jobs: [job({ id: "a" }), f], goods: { rope: 1 }, errand: e }), offers)); expect(group().textContent).toContain(`${num(2)}${GOOD_TEXT.rope.name} 1/4 외 1건 · ${T.hold.errand}`);
    show(withPort(portView({ jobs: [f], goods: { rope: 1 }, errand: e }), offers)); expect(group().textContent).toContain(`${num(1)}${GOOD_TEXT.rope.name} ${P.of(1, 4)} · ${T.hold.errand}`);
    show(withPort(portView({ errand: e }), offers)); expect(group().textContent!.replace(/[▲▼]/, "")).toBe(`${num(0)}${T.hold.errand}`);
    show(withPort(portView({ jobs: [job({ id: "a" }), f], goods: { rope: 1 } }), offers));
    spread(); expect(group().getAttribute("aria-expanded")).toBe("true"); expect(mine()).toEqual(["a", "j1", "o1"]); expect(q('button[data-act="map"]')).toHaveLength(0);
    spread(); show(withPort(portView({ jobs: [job({ id: "a" }), f], goods: { rope: 4 } }), offers)); expect(mine()).toEqual(["j1", "o1"]); expect(one('[data-job="j1"]').textContent).toContain(T.jobs.state.hand);
    one('button[data-act="hand"]').click(); expect(sent).toEqual([{ type: "hand", job: "j1" }]);
    show(portView({ jobs: [{ ...f, to: "p2" }], goods: { rope: 4 } })); expect(q('button[data-act="hand"]')).toHaveLength(0);
  });
  it("같은 물건을 찾는 의뢰가 둘이고 하나만큼만 있으면, 둘 다 건넬 수 있되 모자란다고 알린다", () => {
    const f = job({ text: "g1", kind: "fetch", to: "p1", good: "rope", count: 3, cells: 0 });
    show(portView({ jobs: [f, { ...f, id: "j2", count: 2 }], goods: { rope: 4 } })); tab("pier"); expect(q('button[data-act="hand"]')).toHaveLength(2); for (const id of ["j1", "j2"]) expect(one(`[data-job="${id}"]`).textContent).toContain(T.jobs.either);
    show(portView({ jobs: [f, { ...f, id: "j2", count: 2 }], goods: { rope: 5 } })); expect(text()).not.toContain(T.jobs.either);
  });
  it("그만두기는 한 번 더 묻는다", () => {
    vi.useFakeTimers({ toFake: ["Date"] }); show(portView({ jobs: [job()] })); tab("pier"); spread(); expect(q('button[data-act="abandon"]')).toHaveLength(0); unfold("j1");
    const b = one('button[data-act="abandon"]');
    b.click(); vi.advanceTimersByTime(200); b.click(); // 빠르게 두 번은 한 번으로 친다
    expect(sent).toEqual([]); expect(one('button[data-act="abandon"]').textContent).toBe(P.abandonSure);
    vi.advanceTimersByTime(400); one('button[data-act="abandon"]').click();
    expect(sent).toEqual([{ type: "abandon", job: "j1" }]); vi.useRealTimers();
  });
  it("그만두기를 묻는 동안 묶음을 접거나 칸을 옮기면 확인이 풀린다", () => {
    show(portView({ jobs: [job()] })); tab("pier"); spread(); unfold("j1"); const quit = () => one('button[data-act="abandon"]');
    quit().click(); expect(quit().textContent).toBe(P.abandonSure); spread(); spread(); expect(quit().textContent).toBe(P.abandon);
    quit().click(); tab("market"); tab("pier"); expect(quit().textContent).toBe(P.abandon);
  });
  it("다른 화면을 보러 가면 그만두기 확인이 풀린다", () => {
    show(portView({ jobs: [job()] })); tab("pier"); spread(); unfold("j1"); const quit = () => one('button[data-act="abandon"]');
    quit().click(); expect(quit().textContent).toBe(P.abandonSure); scene.leave!(); expect(quit().textContent).toBe(P.abandon);
  });
  it("건넨 의뢰가 없어지면 초점은 남은 줄이나 묶음 단추로, 아무것도 없으면 들어온 의뢰의 제목으로 간다", () => {
    const fish = (id: string) => job({ id, text: "g1", kind: "fetch", good: "rope", count: 2, cells: 0, to: "p1" });
    show(portView({ jobs: [fish("f"), job()], goods: { rope: 2 } })); tab("pier"); one('button[data-act="hand"]').focus(); show(portView({ jobs: [job()], revision: 2 })); expect(document.activeElement).toBe(one('button[data-act="jobs"]'));
    show(portView({ jobs: [fish("g")], goods: { rope: 2 }, revision: 3 })); one('button[data-act="hand"]').focus(); show(portView({ jobs: [], revision: 4 })); expect(document.activeElement?.textContent).toBe(P.offers);
    const bare = (o: Partial<View>) => withPort(portView(o), { offers: [], errand: null }); // 들어온 의뢰의 제목도 숨는다
    show(bare({ jobs: [fish("h")], goods: { rope: 2 }, revision: 5 })); one('button[data-act="hand"]').focus(); show(bare({ jobs: [], revision: 6 })); expect(document.activeElement).not.toBe(document.body); expect(vis(document.activeElement!)).toBe(true);
  });
  it("심부름: 할 수 있을 때만 단추가 있고, 하는 중이면 맡은 의뢰에 보인다", () => {
    const e = job({ id: "e", text: "errand", kind: "errand", cells: 4, pay: 45 });
    show(withPort(portView(), { errand: e, offers: [] })); tab("pier");
    expect(text()).toContain(LINES.errand);
    one('button[data-act="errand"]').click();
    expect(sent).toEqual([{ type: "errand" }]);
    show(withPort(portView({ errand: e }), { errand: null, offers: [] }));
    expect(q('button[data-act="errand"]')).toHaveLength(0);
    spread(); expect(one('[data-job="e"]').textContent).toContain(T.hold.errand); expect(one('[data-job="e"]').textContent).toContain(T.jobs.endCarry("둘째 불빛"));
  });
  it("아무 일도 없으면 한산하다고 말한다", () => {
    show(withPort(portView(), { errand: null, offers: [] })); tab("pier");
    expect(text()).toContain(LINES.idlePier);
  });
});

it("현상금에는 상대의 이름과 센 정도, 목적지가 보이고 칸 수는 없다", () => {
  const name = cat.foes.find((f) => f.id === "red")!.name, hunt = job({ kind: "hunt", foe: "red", cells: 0, pay: 520 });
  show(withPort(portView(), { offers: [hunt] })); tab("pier");
  const row = one('[data-job="j1"]').textContent!;
  for (const s of [P.hunt("둘째 불빛", name), P.huntFoe(FOES.red.hull, FOES.red.crew), P.near, P.pay(520)]) expect(row).toContain(s);
  const said = () => q("p").map((e) => e.textContent); expect(row).not.toContain("칸"); expect(said()).not.toContain(LINES.hunt);
  show(portView({ jobs: [hunt], revision: 2 })); spread(); unfold("j1"); for (const s of [T.jobs.hunt(name), T.jobs.endHunt("둘째 불빛"), P.huntFoe(FOES.red.hull, FOES.red.crew)]) expect(one('[data-job="j1"]').textContent).toContain(s); expect(said()).toContain(LINES.hunt); // 맡고 나면 갑판장이 싸울 채비를 하라고 한다
});

describe("조선소의 네 자리", () => {
  const ids = () => q("[data-part]").map((e) => e.dataset.part);
  const slots = () => q("button[data-slot]").map((e) => e.dataset.slot);
  const slot = (id: string) => one(`button[data-slot="${id}"]`);
  const plain = ["sail-plain", "hold-plain", "plate-plain", "gun-plain"] as const;
  const parts = (over: object = {}) => ({ sail: "sail-plain", hold: "hold-plain", plate: "plate-plain", gun: "gun-plain", owned: [...plain], ...over }) as View["parts"];
  it("자리마다 달린 것과 살 것의 수가 접힌 채로 보인다. 처음에는 살 것이 있는 첫 자리가 펼쳐 있다", () => {
    show(withPort(portView({}, { money: 300 }), { yard: ["hold-shelf", "hold-wide"] })); tab("yard");
    expect(slots()).toEqual(["sail", "hold"]); expect(slot("sail").textContent).toContain(P.slot.sail); expect(slot("sail").textContent).toContain(`달려 있음: ${PART_TEXT["sail-plain"].name}`); expect(slot("hold").textContent).toContain(P.slotShop(2));
    expect(slot("hold").getAttribute("aria-expanded")).toBe("true"); expect(slot("sail").getAttribute("aria-expanded")).toBe("false");
    expect(ids()).toEqual(["hold-shelf", "hold-wide", "hold-plain"]); // 살 수 있는 것, 살 수 없는 것, 가진 것의 차례
  });
  it("선체 보강과 포는 여기서 팔거나 처음 것 말고 가진 것이 있을 때만 자리가 보인다", () => {
    show(withPort(portView({ grade: 2 }), { yard: ["plate-oak", "gun-long"] })); tab("yard"); expect(slots()).toEqual(["sail", "hold", "plate", "gun"]);
    show(withPort(portView({ grade: 2, parts: parts({ owned: [...plain, "gun-red"] }) }), { yard: ["sail-big"] })); expect(slots()).toEqual(["sail", "hold", "gun"]);
  });
  it("한 자리를 펼치면 다른 자리는 접힌다. 다시 누르면 모두 접힌다", () => {
    show(withPort(portView({ grade: 2 }), { yard: ["sail-big", "gun-long"] })); tab("yard"); slot("gun").click();
    expect(ids()).toEqual(["gun-long", "gun-plain"]); expect(slot("sail").getAttribute("aria-expanded")).toBe("false");
    slot("gun").click(); expect(ids()).toEqual([]);
  });
  it("눌러 펼치면 작은 화면에서도 첫 칸과 누른 줄이 보이게 필요한 만큼만 내린다. 접을 때와 새 상태가 올 때는 내리지 않는다", () => {
    const seen: [Element, unknown][] = [], was = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element, o?: unknown) { seen.push([this, o]); };
    try {
      const v = (o: Partial<View> = {}) => withPort(portView({ grade: 2, ...o }), { yard: ["sail-big", "gun-long"] });
      show(v()); tab("yard"); seen.length = 0; slot("gun").click();
      expect(seen).toEqual([[one('[data-part="gun-long"]'), { block: "nearest" }], [slot("gun"), { block: "nearest" }]]); // 첫 칸을 보인 뒤 누른 줄도
      seen.length = 0; show(v({ revision: 4 })); expect(seen).toEqual([]);
      slot("gun").click(); expect(seen).toEqual([]);
    } finally { Element.prototype.scrollIntoView = was; }
  });
  it("펼친 자리와 초점은 새 상태가 와도, 부품을 사도 남는다", () => {
    const v = (o: Partial<View> = {}) => withPort(portView({ grade: 2, ...o }, { money: 5000 }), { yard: ["sail-big", "gun-long"] });
    show(v()); tab("yard"); slot("gun").focus(); slot("gun").click(); show(v({ revision: 4 })); expect(ids()).toEqual(["gun-long", "gun-plain"]); expect(document.activeElement).toBe(slot("gun"));
    show(v({ revision: 5, parts: parts({ gun: "gun-long", owned: [...plain, "gun-long"] }) })); expect(ids().sort()).toEqual(["gun-long", "gun-plain"]); expect(slot("gun").textContent).toContain(PART_TEXT["gun-long"].name);
  });
  it("다른 항구에 가면 그 항구에서 살 것이 있는 첫 자리가 펼쳐진다", () => {
    show(withPort(portView({ grade: 2 }), { yard: ["sail-big"] })); tab("yard"); slot("hold").click();
    show(withPort(portView({ grade: 2, arrivals: 1 }), { id: "p2", yard: ["gun-long"] })); expect(slot("gun").getAttribute("aria-expanded")).toBe("true");
  });
  it("포와 선체 보강의 쓸모를 글로 적는다", () => {
    const v = (yard: View["parts"]["owned"]) => withPort(portView({ grade: 2 }, { money: 5000 }), { yard });
    show(v(["gun-long", "gun-chain", "gun-swivel"])); tab("yard");
    expect(one('[data-part="gun-long"]').textContent).toContain(P.shotFar(1)); expect(one('[data-part="gun-chain"]').textContent).toContain(P.shot(T.fight.move.chain, 1)); expect(one('[data-part="gun-swivel"]').textContent).toContain(P.shot(T.fight.move.grape, 1));
    expect(one('[data-part="gun-plain"]').textContent).toContain(P.noTrait);
    show(withPort(portView({ grade: 2, parts: parts({ owned: [...plain, "gun-red"] }) }), { yard: [] })); slot("gun").getAttribute("aria-expanded") === "true" || slot("gun").click(); expect(one('[data-part="gun-red"]').textContent).toContain(P.shot(T.fight.move.iron, 1));
  });
  it("덜 부서지는 정도 둘을 글로 가른다", () => {
    show(withPort(portView({ grade: 2 }, { money: 5000 }), { yard: ["plate-oak", "plate-iron"] })); tab("yard");
    expect(one('[data-part="plate-oak"]').textContent).toContain(P.guard); expect(one('[data-part="plate-oak"]').textContent).not.toContain(P.guard2); expect(one('[data-part="plate-iron"]').textContent).toContain(P.guard2);
  });
  it("큰 배와 발견을 처음부터 함께 보이고, 그 뒤에는 가장 큰 배, 숨은 섬까지 찾으면 오랜 단골이 다음 목표다", () => {
    show(portView({}, { money: 200 })); tab("yard"); for (const s of [P.goalLeft(RULES.grade2Price - 200), T.goal.ship, T.goal.find(0), T.goal.fog]) expect(one("[data-goal]").textContent).toContain(s);
    show(portView({ grade: 2 })); expect(q("[data-goal] [data-done]").map((e) => e.dataset.done)).toEqual(["true", "false"]);
    const after = portView({ grade: 2, fog: "seen", nearFound: 4 });
    show(after); expect(one("[data-goal]").textContent).toContain(T.goal.big);
    const all = { ...after, grade: 4, isles: Array.from({ length: 6 }, (_, i) => ({ id: `y${i}`, cell: [i, 0] as [number, number] })) };
    show({ ...all, bonds: { p1: 12 } }); expect(one("[data-goal]").textContent).toContain(T.goal.bond(1, 4)); expect(one("[data-goal]").textContent).not.toContain(T.goal.fog);
    show({ ...all, bonds: { p1: 12, p2: 12, p3: 12, p4: 12 } }); expect(one("[data-goal]").textContent).toContain(LINES.bondAll);
  });
});

describe("조선소", () => {
  const part = (id: string) => one(`[data-part="${id}"]`);
  it("파는 부품과 가진 부품을 좋은 점, 나쁜 점과 함께 보인다", () => {
    show(portView({}, { money: 600 })); tab("yard");
    expect(q("[data-part]").map((e) => e.dataset.part).sort()).toEqual(["sail-big", "sail-patch", "sail-plain"]);
    for (const s of [PART_TEXT["sail-big"].name, P.speed(35), P.cells(-2), P.won(320)]) expect(part("sail-big").textContent).toContain(s);
    expect(part("sail-plain").textContent).toContain(P.fitted);
    one("button", part("sail-big")).click();
    expect(sent).toEqual([{ type: "buyPart", part: "sail-big" }]);
  });
  it("가졌지만 달지 않은 것은 바꿔 단다. 짐이 많아 못 달면 까닭을 적는다", () => {
    const parts = { sail: "sail-plain", hold: "hold-plain", plate: "plate-plain", gun: "gun-plain", owned: ["sail-plain", "hold-plain", "sail-big"] } as const;
    show(portView({ parts: { ...parts, owned: [...parts.owned] } })); tab("yard");
    one("button", part("sail-big")).click();
    expect(sent).toEqual([{ type: "fitPart", part: "sail-big" }]);
    show(portView({ parts: { ...parts, owned: [...parts.owned] }, cells: { used: 11, max: 12 } }));
    expect(one("button", part("sail-big")).disabled).toBe(true); expect(part("sail-big").textContent).toContain(P.noFit);
  });
  it("돈이 모자란 부품은 막힌다", () => {
    show(portView({}, { money: 10 })); tab("yard");
    expect(one("button", part("sail-big")).disabled).toBe(true); expect(part("sail-big").textContent).toContain(P.poor);
  });
  it("수리: 값이 보이고, 성하면 막힌다. 돈이 없어도 절반 아래면 고칠 수 있다", () => {
    show(portView({}, { hull: 7 })); tab("yard");
    expect(text()).toContain(P.hull(7, 10)); expect(one('button[data-act="repair"]').textContent).toContain(P.won(24));
    one('button[data-act="repair"]').click();
    expect(sent).toEqual([{ type: "repair" }]);
    show(portView()); expect(q('button[data-act="repair"]')).toHaveLength(0); expect(text()).toContain(P.fixed);
    show(portView({}, { hull: 3, money: 0 })); expect(one('button[data-act="repair"]').disabled).toBe(false); expect(text()).toContain(P.repairHalf);
    show(portView({}, { hull: 7, money: 0 })); expect(one('button[data-act="repair"]').disabled).toBe(true); expect(text()).toContain(P.poor);
  });
  it("등급은 한 번만 올린다", () => {
    show(portView({}, { money: 100 })); tab("yard");
    expect(one('button[data-act="upgrade"]').disabled).toBe(true);
    show(portView({}, { money: RULES.grade2Price })); one('button[data-act="upgrade"]').click();
    expect(sent).toEqual([{ type: "upgrade" }]);
    show(portView({ grade: 2 })); expect(q('button[data-act="upgrade"]')).toHaveLength(0);
  });
});

describe("출항 준비와 귀띔", () => {
  const dest = (id: string) => one(`button[data-to="${id}"]`).textContent!;
  it("보급품은 다섯 개, 안 되면 한 개를 권하고, 그것도 안 되면 막고 까닭을 적는다", () => {
    show(portView({}, { supply: 0 })); tab("depart"); const b = one('[data-prep] button[data-act="supply"]'); expect(b.textContent).toContain(P.won(25)); b.click();
    expect(sent).toEqual([{ type: "supply", count: 5 }]); expect(q('[data-prep] button[data-act="repair"]')).toHaveLength(0);
    show(portView({}, { supply: 0, money: 7 })); expect(b.textContent).toContain(P.pieces(1)); b.click(); expect(sent.at(-1)).toEqual({ type: "supply", count: 1 });
    show(portView({}, { supply: 0, money: 0 })); expect(b.disabled).toBe(true); expect(one("[data-prep]").textContent).toContain(P.poor);
    show(portView({}, { supply: 0, goods: { salt: 12 } })); expect(b.disabled).toBe(true); expect(one("[data-prep]").textContent).toContain(P.full);
  });
  it("선체가 절반 아래면 여기서 고친다. 돈이 없으면 절반까지는 거저다", () => {
    show(portView({}, { hull: 3 })); tab("depart"); const b = one('[data-prep] button[data-act="repair"]'); expect(b.textContent).toContain(P.won(56)); b.click(); expect(sent).toEqual([{ type: "repair" }]);
    show(portView({}, { hull: 3, money: 0 })); expect(b.disabled).toBe(false); expect(one("[data-prep]").textContent).toContain(P.repairHalf);
    show(portView({}, { hull: 5 })); expect(q("[data-prep]")).toHaveLength(0);
  });
  it("돈이 모자라면 실제로 낼 돈과, 그만큼만 고친다는 말이 나온다", () => {
    for (const [hull, money, cost, note] of [[3, 0, 0, P.repairHalf], [3, 8, 8, P.repairHalf], [3, 16, 16, P.repairPart], [4, 20, 16, P.repairPart], [3, 56, 56, ""]] as const) {
      show(portView({}, { hull, money }));
      for (const name of ["depart", "yard"]) {
        tab(name); const row = one('button[data-act="repair"]').closest<HTMLElement>(".item")!;
        expect(row.textContent).toContain(P.won(cost));
        for (const n of [P.repairHalf, P.repairPart]) expect(q("span", row).some((e) => e.textContent === n), `${hull} ${money} ${name}`).toBe(n === note);
      }
    }
  });
  it("값만 적힌 단추에도 무엇의 단추인지 들린다", () => {
    const v = withPort(portView({ jobs: [job()] }, { supply: 0, money: 5000 }), { offers: [job({ id: "offer", pay: 90 })] });
    show(v);
    const salt = v.port!.goods.find((g) => g.good === "salt")!;
    const buy = one('button[data-act="buy"]', good("salt")), sell = one('button[data-act="sell"]', good("salt"));
    expect(buy.getAttribute("aria-label")).toBe(`소금 구매 ${P.won(salt.buy)}`);
    expect(sell.getAttribute("aria-label")).toBe(`소금 판매 ${P.won(salt.sell)}`);
    expect([buy.textContent, sell.textContent]).toEqual([`구매${P.won(salt.buy)}`, `판매${P.won(salt.sell)}`]);
    buy.focus();
    show(withPort({ ...v, revision: 2 }, { goods: v.port!.goods.map((g) => g.good === "salt" ? { ...g, buy: 37, sell: 19 } : g) }));
    expect(document.activeElement).toBe(one('button[data-act="buy"]', good("salt")));
    expect([buy.getAttribute("aria-label"), sell.getAttribute("aria-label")]).toEqual(["소금 구매 37G", "소금 판매 19G"]);
    expect([buy.textContent, sell.textContent]).toEqual(["구매37G", "판매19G"]);
    tab("depart");
    const supply = one('[data-prep] button[data-act="supply"]');
    expect(supply.getAttribute("aria-label")).toBe(`보급품 5개 ${P.won(5 * RULES.supplyPrice)}`);
    expect(supply.textContent).toBe(`5개${P.won(5 * RULES.supplyPrice)}`);
    expect(supply.parentElement!.querySelector(".mid .dim")!.textContent).toBe("보급품 0개");
    supply.focus();
    show({ ...v, revision: 3, money: RULES.supplyPrice });
    expect(document.activeElement).toBe(one('[data-prep] button[data-act="supply"]'));
    expect(supply.getAttribute("aria-label")).toBe(`보급품 1개 ${P.won(RULES.supplyPrice)}`);
    expect(supply.textContent).toBe(`1개${P.won(RULES.supplyPrice)}`);
    supply.click(); expect(sent).toEqual([{ type: "supply", count: 1 }]);
    tab("yard"); for (const b of q('[data-part] button')) expect(Object.values(PART_TEXT).some((p) => b.textContent!.includes(p.name))).toBe(true);
    tab("pier");
    const accept = one('[data-job="offer"] button[data-act="accept"]');
    expect(accept.textContent).toBe(`${P.accept}${P.pay(90)}`);
    expect(document.getElementById(accept.getAttribute("aria-describedby")!)!.textContent).toBe("둘째 불빛까지 · 3칸 · 바로 가는 곳");
    spread(); unfold("j1");
    const abandon = one('button[data-act="abandon"]');
    expect(document.getElementById(abandon.getAttribute("aria-describedby")!)!.textContent).toBe("짐 나르기");
  });
  it("다른 의뢰를 펴면 앞의 확인은 바로 풀린다", () => {
    show(portView({ jobs: [job(), job({ id: "j2" })] })); tab("pier"); spread(); unfold("j1"); one('button[data-act="abandon"]').click();
    unfold("j2"); expect(one('button[data-act="abandon"]').textContent).toBe(P.abandon); unfold("j1"); expect(one('button[data-act="abandon"]').textContent).toBe(P.abandon);
  });
  it("의뢰가 있는 곳이 맨 위로 오고, 의뢰와 짐과 소문이 붙는다. 이름은 새지 않는다", () => {
    show(portView()); tab("depart"); expect(dest("p4")).toContain(P.hint.fresh); expect(q("button[data-to]")[0].dataset.to).toBe("p2");
    const v = portView({ jobs: [job({ to: "p4" }), job({ id: "j2", to: "p4", pay: 30 })], rumors: [{ from: "p1", port: "p4", good: "tea", dir: "down", left: 4, teller: "t3" }] }, { goods: { salt: 3 } });
    show({ ...v, ports: v.ports.map((p) => (p.id === "p4" ? { ...p, memo: { n: 0, sell: { salt: 60 } } } : p)) });
    expect(q("button[data-to]")[0].dataset.to).toBe("p4");
    for (const s of ["짐 나르기 · 70G 외 1건", P.hint.cargo("소금", 3, 60), P.hint.rumor(GOOD_TEXT.tea.name, false)]) expect(dest("p4")).toContain(s);
    expect(text()).not.toContain("항구사");
  });
  it("모자란 의뢰는 몇 개가 더 필요한지, 현상금은 가는 길에 상대가 있다고, 시세가 낮던 곳에는 구할 곳이라고 붙는다", () => {
    const f = job({ id: "f", text: "g1", kind: "fetch", good: "rope", count: 4, cells: 0, to: "p2" }), v = portView({ arrivals: 5, jobs: [f, job({ id: "h", kind: "hunt", foe: "red", to: "p4", cells: 0 })] }, { goods: { rope: 1 } });
    show({ ...v, ports: v.ports.map((p) => (p.id === "p4" ? { ...p, memo: { n: 4, sell: { rope: 1 } } } : p)) }); tab("depart");
    expect(dest("p2")).toContain(T.jobs.short(GOOD_TEXT.rope.name, 3)); expect(dest("p4")).toContain(T.jobs.foe); expect(dest("p4")).toContain(T.jobs.getAt(GOOD_TEXT.rope.name));
    expect(q("button[data-to]")[0].dataset.to).toBe(v.port!.departs[0].to); // 끝낼 것이 없으면 차례를 바꾸지 않는다
  });
  it("귀띔은 조각마다 따로 있고, 바뀌면 다시 그린다", () => {
    const bits = () => q('button[data-to="p4"] .hints span').map((e) => e.textContent);
    const at = (pay: number) => { const v = portView({ jobs: [job({ to: "p4", pay })] }, { goods: { salt: 3 } }); show({ ...v, ports: v.ports.map((p) => (p.id === "p4" ? { ...p, memo: { n: 0, sell: { salt: 60 } } } : p)) }); };
    at(70); tab("depart"); expect(bits()).toEqual([`${T.jobs.carry} · ${P.won(70)}`, P.hint.cargo("소금", 3, 60)]);
    at(90); expect(bits()).toEqual([`${T.jobs.carry} · ${P.won(90)}`, P.hint.cargo("소금", 3, 60)]);
  });
});

describe("출항", () => {
  it("갈 곳마다 시간이 있고, 안 가 본 곳은 이름이 새지 않는다", () => {
    const v = portView();
    show(v); tab("depart");
    expect(q("button[data-to]").map((b) => b.dataset.to).sort()).toEqual(["p2", "p4"]);
    const b = one('button[data-to="p2"]');
    expect(b.textContent).toContain("둘째 불빛"); expect(b.textContent).toContain(P.minutes(10)); expect(text()).not.toContain("항구이");
    copy = { ...copy, cat: { ...copy.cat, ports: copy.cat.ports.map((p) => p.id === "p2" ? { ...p, name: "UNVISITED-NAME", dim: "A long alias that stays visible until the first visit" } : p) } };
    copyRevision++;
    b.focus();
    show(v);
    expect(b.textContent).toContain("A long alias that stays visible until the first visit");
    expect(el.innerHTML).not.toContain("UNVISITED-NAME");
    expect(document.activeElement).toBe(b);
    b.click();
    expect(sent).toEqual([{ type: "depart", to: "p2" }]);
  });
  it("채비를 갖추면 비용만 보이고, 팔아 모자라면 현재 시장과 방문한 취급 기록을 구분한다", () => {
    const base = portView({}, { money: 9_999 });
    const seen = { n: 2, sell: { wax: 14 } };
    const ports = base.ports.map((p) => p.id === "p2" ? { ...p, known: true, memo: seen }
      : p.id === "p3" ? { ...p, known: false, memo: { n: 3, sell: { wax: 5 } } } : p);
    const v = { ...base, ports, captain: { ...base.captain, dream: "trade" as const } };
    const last = { ms: 1, tailwindMs: 0, supply: 1, ok: true, needs: [], pays: { money: 6_000, goods: { salt: 3 } } };
    const goods = v.port!.goods.filter((g) => g.good === "salt");
    const ready = withPort(v, { last, goods });
    show(ready); tab("depart");
    expect(one("[data-last]").textContent).toContain(P.won(6_000));
    expect(q("[data-last] li")).toHaveLength(0);
    const lost = withPort({ ...ready, goods: { salt: 1 }, revision: ready.revision + 1 }, { last: {
      ...last, ok: false, needs: [{ k: "fog", n: 2, max: 3 }, { k: "near", n: 1, max: 3 }],
    } });
    show(lost);
    const rows = q("[data-last] li");
    expect(rows.map((r) => r.dataset.need)).toEqual(["near", "fog"]);
    expect(rows[0].textContent).toContain(T.last.missing(2));
    expect(rows[0].querySelector("strong")?.textContent).toContain(GOOD_TEXT.salt.name);
    expect(rows[1].textContent).toContain(T.last.seenAt(GOOD_TEXT.wax.name, "항구이"));
    expect(one("[data-last]").textContent).not.toContain("항구삼");
    expect(q('button[data-act="last"]')).toHaveLength(0);
    show({ ...ready, goods: { salt: 3 }, revision: lost.revision + 1 });
    expect(q("[data-last] li")).toHaveLength(0);
    expect(one('button[data-act="last"]').textContent).toContain(T.last.go);
  });
  it("지정품 구매는 상품명을 반복하지 않고 항구 조건과 부족량을 중복하지 않는다", () => {
    const v = portView({}, { money: 9_999 });
    const item = v.port!.goods[0];
    const x = { ...v, captain: { ...v.captain, dream: "promise" as const } };
    show(withPort(x, { goods: [{ ...item, good: "wax", buyTotals: [20] }], last: {
      ms: 1, tailwindMs: 0, supply: 1, ok: false, needs: [
        { k: "port", n: 0, max: 1 }, { k: "wax", n: 0, max: 1 }, { k: "mates", n: 1, max: 4 },
      ], pays: { money: 0, goods: {} },
    } }));
    tab("depart");
    const wax = one('[data-last] [data-need="wax"]');
    expect(wax.querySelector("p.dim")?.textContent).toBe(T.last.missing(1));
    expect(wax.querySelector("p strong")?.textContent).toBe(`${P.tabs.market} · ${P.buy}`);
    const dock = one('[data-last] [data-need="port"]');
    expect(dock.textContent).toContain(T.last.need.port);
    expect(dock.querySelector("p")).toBeNull();
    const mates = one('[data-last] [data-need="mates"]');
    expect(mates.textContent).toContain("1/4");
    expect(mates.textContent).not.toContain("−3");
  });
  it.each(["full", "poor"] as const)("구매할 수 없어도 현재 시장의 취급 품목은 안내한다: %s", (reason) => {
    const v = portView({ money: reason === "poor" ? 0 : 6_000, cells: { used: reason === "full" ? 12 : 6, max: 12 } });
    const salt = v.port!.goods.find((g) => g.good === "salt")!;
    const ports = v.ports.map((p) => p.id === "p2" ? { ...p, known: true, memo: { n: 2, sell: { salt: 20 } } } : p);
    show(withPort({ ...v, ports, captain: { ...v.captain, dream: "trade" } }, {
      goods: [{ ...salt, buyTotals: [] }],
      last: { ms: 1, tailwindMs: 0, supply: 1, ok: false, needs: [{ k: "near", n: 1, max: 3 }], pays: { money: 0, goods: {} } },
    }));
    tab("depart");
    const row = one('[data-last] [data-need="near"]');
    for (const word of [T.last.missing(2), P.tabs.market, GOOD_TEXT.salt.name, P[reason]]) expect(row.textContent).toContain(word);
    expect(row.textContent).not.toContain(T.last.seenAt(GOOD_TEXT.salt.name, "항구이"));
    expect(row.querySelector("strong")).toBeNull();
  });
  it("마지막 항해의 금액과 물건은 순서대로 한 번씩 보인다. 안 내는 값은 빠진다", () => {
    const v = portView();
    const last = { ms: 60_000, tailwindMs: 0, supply: 1, ok: true, needs: [], pays: { money: 1_070, goods: { salt: 2, fish: 0, glass: 1 } } };
    const final = withPort({ ...v, captain: { ...v.captain, dream: "chart" } }, { last });
    show(final); tab("depart");
    const costs = () => q("[data-last] p.dim").map((p) => p.textContent).filter((s) => s?.startsWith("떠날 때 씀:"));
    expect(costs()).toEqual([`떠날 때 씀: 1,070G, 소금 2개, ${GOOD_TEXT.glass.name} 1개`]);
    show(withPort(final, { last: { ...last, pays: { money: 0, goods: {} } } }));
    expect(costs()).toEqual([]);
  });
  it("순풍이 있으면 순풍을 쓴 뒤의 시간도 보인다", () => {
    show(portView({}, { tailwindMs: 1_200_000 })); tab("depart");
    expect(one('button[data-to="p2"]').textContent).toContain(P.tailwind(2));
    show(portView()); expect(one('button[data-to="p2"]').textContent).not.toContain("순풍");
    show(portView({}, { tailwindMs: 1000 })); expect(one('button[data-to="p2"]').textContent).not.toContain("순풍"); // 줄어드는 것이 없으면 말하지 않는다
  });
  it("보급이 없거나 선체가 많이 상했으면 말해 준다", () => {
    show(portView()); tab("depart");
    expect(q("[data-prep]")).toHaveLength(0);
    show(portView({}, { supply: 0 })); expect(text()).toContain(P.noSupply); expect(text()).not.toContain(P.noSupplyCrew);
    const mate = (aboard: boolean) => [{ id: "star", aboard, mood: 3, sailed: 0, tale: 0 }] as View["crew"];
    show(portView({ crew: mate(true) }, { supply: 0 })); expect(text()).toContain(P.noSupplyCrew); expect(text()).not.toContain(P.noSupply); // 선원이 타면 사기도 떨어질 수 있다
    show(portView({ crew: mate(false) }, { supply: 0 })); expect(text()).toContain(P.noSupply);
    show(portView({}, { hull: 3 })); expect(text()).toContain(P.wornHull);
  });
});

describe("갑판장의 말", () => {
  it("첫 항해는 첫말, 처음 온 항구는 소개, 다시 오면 다시 온 말", () => {
    show(portView()); expect(text()).toContain(LINES.first);
    show(portView({}, { arrivals: 1 })); expect(text()).toContain("첫째 항구다."); expect(text()).toContain(TIPS.pier); // 부두 귀띔은 소개말을 밀어내지 않고 그 아래에 적는다
    const v = portView({}, { arrivals: 4 }); v.ports = v.ports.map((p) => (p.id === "p1" ? { ...p, memo: { n: 1, sell: {} } } : p));
    show(v); expect(text()).toContain("또 왔다.");
  });
  it("언어만 바꾸면 같은 재방문 대사를 새 자료에서 고른다", () => {
    const base = portView({}, { arrivals: 4 });
    const v = { ...base, ports: base.ports.map((p) => p.id === "p1" ? { ...p, memo: { n: 1, sell: {} } } : p) };
    show(v);
    expect(text()).toContain("또 왔다.");
    copy = { ...copy, cat: { ...copy.cat, ports: copy.cat.ports.map((p) => p.id === "p1" ? { ...p, again: p.again.map((_, i) => `REVISIT-${i}`) } : p) } };
    copyRevision++;
    show(v);
    const p = copy.cat.ports.find((p) => p.id === "p1")!;
    expect(text()).toContain(`REVISIT-${v.arrivals % p.again.length}`);
    expect(text()).not.toContain("또 왔다.");
    expect(sent).toEqual([]);
  });
  it("길잡이가 있으면 그 말을 먼저 한다. 첫 항해에는 첫말 아래에 할 일을 한 줄로 적는다", () => {
    show(portView()); expect(text()).toContain(LINES.first); expect(text()).toContain(P.lead("생선", "둘째 불빛"));
    show(portView({ lead: null })); expect(text()).toContain(P.leadNone);
    show(portView({}, { goods: { salt: 1 } })); expect(q(".lead").map((e) => e.textContent)).toEqual([P.leadGo("소금", "넷째 불빛")]);
    show(portView({ tip: "depart", lead: { good: "fish", to: "p2" } })); expect(q(".lead").map((e) => e.textContent)).toEqual([P.lead("생선", "둘째 불빛")]); // 의뢰부터 맡아도 계속 짚는다
    show(portView({ tip: "depart", lead: null })); expect(q(".lead").map((e) => e.textContent)).toEqual([TIPS.depart]); // 의뢰만 맡았거나, 가진 것을 비싸게 팔 곳이 없다
    show(portView({ arrivals: 1, tip: "sell" })); expect(text()).toContain("장사가 쏠쏠해요");
  });
  it("그림이 있으면 얼굴과 물건의 그림을 넣고, 없으면 글만 나온다", () => {
    show(portView()); expect(q("img")).toHaveLength(0);
  });
});

it("끊기면 행동 단추가 모두 막히고 칸은 넘길 수 있다", () => {
  show(withPort(portView({ jobs: [job()] }, { money: 5000, hull: 5 }), { canHear: true, offers: [job({ id: "j9" })] }), false);
  for (const name of Object.keys(P.tabs)) {
    tab(name);
    for (const b of q("button:not([data-tab], [data-act=owned], [data-act=jobs], [data-act=job])")) expect(b.disabled, `${name} ${b.textContent}`).toBe(true);
  }
});
it("항구 자료가 없는 화면이 와도 던지지 않는다", () => { expect(() => show(portView({ port: null }))).not.toThrow(); });

describe("방금 마친 의뢰", () => {
  const paid = portView({ arrivals: 3, log: [
    { k: "job", text: "c2", to: "p1", pay: 55, n: 2, at: 1 },
    { k: "job", text: "c1", to: "p1", pay: 1070, got: { goods: { good: "fish", n: 1, of: 3 } }, n: 3, at: 2 },
    { k: "job", text: "errand", to: "p1", pay: 45, n: 3, at: 3 },
  ] });
  it("이번 정박에 받은 삯과 덤, 고맙다는 말이 시장과 부두에 보인다", () => {
    show(paid);
    const box = one("[data-paid]").textContent!;
    expect(box).toContain(`${P.fanfare(2)} · +1,115G`); tab("pier");
    const long = one("[data-paid]").textContent!;
    for (const s of [P.paidHead, "고맙네.", P.paid(1070), "+1,070G", P.giftGot(null, GOOD_TEXT.fish.name, 1, 3), LINES.errandThanks, P.paid(45)]) expect(long).toContain(s);
    expect(long).not.toContain("55G");
    tab("yard"); expect(q("[data-paid]")).toHaveLength(0);
  });
  it("돈으로 받은 덤은 받은 돈에 더하고, 물건은 더하지 않는다", () => {
    show(portView({ arrivals: 3, log: [{ k: "job", text: "c1", to: "p1", pay: 80, got: { money: 60 }, n: 3, at: 1 }] })); scene.arrived!();
    expect(one("[data-paid]").textContent).toBe(`${P.fanfare(1)} · +140G`); expect(one(".fanfare").textContent).toContain("+140G");
    tab("pier"); expect(one("[data-paid]").textContent).toContain(P.paid(80)); expect(one("[data-paid]").textContent).toContain(P.giftGot(60, "", 0, 0));
  });
  it("입항 축하가 남아 있으면 언어만 바꾸고 원래 시각에 지운다", () => {
    vi.useFakeTimers();
    try {
      show(paid);
      scene.arrived!();
      const cheer = one(".fanfare");
      vi.advanceTimersByTime(2_000);
      const { T } = copy;
      copy = { ...copy, T: { ...T, port: { ...T.port, got: (won) => `RECEIVED:${won}` } } };
      copyRevision++;
      show(paid);
      expect(one(".fanfare")).toBe(cheer);
      expect(cheer.textContent).toContain("RECEIVED:1115");
      vi.advanceTimersByTime(500);
      expect(q(".fanfare")).toHaveLength(0);
      expect(sent).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });
  it("다음 항구로 가면 사라지고, 금액이 없는 옛 기록은 보이지 않는다", () => {
    show(paid); show({ ...paid, arrivals: 4 }); expect(q("[data-paid]")).toHaveLength(0);
    show(portView({ arrivals: 3, log: [{ k: "job", text: "c1", to: "p1", n: 3, at: 1 }] })); expect(q("[data-paid]")).toHaveLength(0);
  });
});

describe("입항 축하", () => {
  it("받은 삯을 잠깐 보이고 스스로 사라진다. 받은 것이 없으면 없다", () => {
    vi.useFakeTimers();
    show(portView({ arrivals: 3 })); scene.arrived!(); expect(q(".fanfare")).toHaveLength(0);
    show(portView({ arrivals: 3, log: [{ k: "job", text: "c1", to: "p1", pay: 80, n: 3, at: 1 }] })); scene.arrived!();
    expect(one(".fanfare").textContent).toBe(`+80G${P.fanfare(1)}`); expect(one(".fanfare").getAttribute("aria-hidden")).toBe("true");
    vi.advanceTimersByTime(2600); expect(q(".fanfare")).toHaveLength(0); vi.useRealTimers();
  });
});
it("건넬 물건이 모인 의뢰가 있으면 맡은 일이 맨 위로 온다", () => {
  const f = job({ text: "g1", kind: "fetch", to: "p1", good: "rope", count: 4 }), offers = [job({ id: "o1" })];
  show(withPort(portView({ jobs: [job({ id: "a" }), f] }), { offers })); tab("pier"); expect(q("[data-job]").map((e) => e.dataset.job).at(0)).not.toBe("j1");
  show(withPort(portView({ jobs: [job({ id: "a" }), f], goods: { rope: 4 } }), { offers })); expect(q("[data-job]")[0].dataset.job).toBe("j1");
});
it("첫 정박에는 권한 물건이 맨 위에 오고, 사고 난 뒤에도 자리를 지킨다", () => {
  const order = () => q("[data-good]").map((e) => e.dataset.good);
  show(portView({ lead: { good: "fish", to: "p2" } })); expect(order().slice(0, 3)).toEqual(["fish", "salt", "rope"]);
  show(portView({ revision: 2, lead: { good: "salt", to: "p4" } }, { goods: { salt: 1 } })); expect(order()[0]).toBe("fish");
  show(portView({ revision: 3, arrivals: 1, lead: null })); expect(order()[0]).toBe("salt");
});
it("첫 정박에 아무것도 사기 전에 권할 물건이 바뀌면(의뢰를 맡음) 맨 윗줄도 따라간다. 권할 것이 없어지면 앞의 것을 지킨다", () => {
  const order = () => q("[data-good]").map((e) => e.dataset.good);
  show(portView({ lead: { good: "fish", to: "p2" } })); expect(order()[0]).toBe("fish");
  show(portView({ revision: 2, lead: { good: "salt", to: "p4" } })); expect(order()[0]).toBe("salt"); expect(text()).toContain(P.lead("소금", "넷째 불빛"));
  show(portView({ revision: 3, lead: null })); expect(order()[0]).toBe("salt");
});
it("실은 것을 비싸게 팔 곳이 출항 칸에도 보인다", () => {
  show(portView({ lead: { good: "fish", to: "p2" } }, { goods: { fish: 2 } })); tab("depart");
  const hint = (to: string) => one(`button[data-to="${to}"]`).textContent;
  expect(hint("p2")).toContain(P.hint.lead("생선")); expect(hint("p2")).not.toContain(P.hint.fresh); expect(hint("p4")).toContain(P.hint.fresh);
});
describe("의뢰에 쓸 물건", () => {
  // 다른 항구에서 본 값이 낮아 지금 사면 손해인 소금
  const loss = (jobs: View["jobs"], have = 0): View => { const v = portView({ arrivals: 5, jobs }, { arrivals: 5, goods: have === 0 ? {} : { salt: have } }); return { ...v, ports: v.ports.map((p) => (p.id === "p2" ? { ...p, known: true, memo: { n: 4, sell: { salt: 1 } } } : p)) }; };
  const fetch = (pay: number) => [job({ kind: "fetch", to: "p1", good: "salt", count: 2, cells: 0, pay })];
  const shown = () => q(".deal, .need", good("salt")).filter((e) => !e.hidden).map((e) => e.textContent);
  it("모자라면 손해라고 하지 않고 몇 개 필요한지만 보인다. 펼치면 그보다 더 사는 것만 말린다", () => {
    show(loss([])); expect(shown()).toEqual([P.deal.loss]);
    show(loss(fetch(200))); expect(shown()).toEqual([P.need(2, 0)]);
    q('[data-act="buy"]', good("salt"))[0].click(); expect(good("salt").textContent).toContain(P.warnNeed(2)); expect(good("salt").textContent).not.toContain(P.warnAll("둘째 불빛"));
  });
  it("다른 항구에 팔아 남는 개수가 의뢰에 모자란 것보다 적어도, 의뢰에 쓸 것까지 세어 말한다", () => {
    const g = portView().port!.goods.find((x) => x.good === "salt")!;
    const seen = (sell: number): View => { const v = loss(fetch(200)); return { ...v, ports: v.ports.map((p) => (p.id === "p2" ? { ...p, memo: { n: 4, sell: { salt: sell } } } : p)) }; };
    const at = (sell: number) => { show(seen(sell)); if (one('button[data-act="buy"]', good("salt")).getAttribute("aria-expanded") !== "true") one('button[data-act="buy"]', good("salt")).click(); return good("salt").textContent!; };
    // 여기서 하나만 사서 팔면 남는 값: 셋째부터는 남지 않는다
    expect(gainCount(g.buyTotals, g.buy + 1, 0)).toBe(1);
    expect(at(g.buy + 1)).toContain(P.warnNeed(2)); expect(at(g.buy + 1)).not.toContain(P.warnSome(1, "둘째 불빛"));
    // 의뢰에 둘을 쓰고도 더 사서 팔면 남는 값: 둘을 합친 개수를 말하고 그 개수의 단추를 둔다
    const third = g.buyTotals[2] - g.buyTotals[1], text = at(third + 1);
    expect(text).toContain(P.warnSome(3, null)); expect(one('button[data-count="gain"]', good("salt")).textContent).toContain(P.gainCount(3));
  });
  it("다 모았거나 삯이 값만 못하면 손해라고 한다", () => {
    show(loss(fetch(2))); expect(shown()).toEqual([P.deal.loss, P.need(2, 0)]);
    show(loss(fetch(200), 2)); expect(shown()).toContain(P.need(2, 2)); expect(text()).not.toContain(P.warnNeed(2));
  });
});
it("첫 항해에는 무엇을 사서 어디로 갈지 짚고, 형편 다섯 가지를 글로 적는다", () => {
  show(portView({ lead: { good: "fish", to: "p2" } })); expect(text()).toContain(P.lead("생선", "둘째 불빛")); expect(text()).not.toContain(P.leadNone);
  const at = (sell: number, have = 0) => { const v = portView({ arrivals: 5 }, { goods: { salt: have } }); return { ...v, ports: v.ports.map((p) => (p.id === "p2" ? { ...p, known: true, memo: { n: 4, sell: { salt: sell } } } : p)) }; };
  const row = portView().port!.goods.find((g) => g.good === "salt")!;
  show(at(row.buy + 9)); expect(good("salt").textContent).toContain(P.deal.gain("항구이", 9));
  show(at(row.buy - 5)); expect(good("salt").textContent).toContain(P.deal.loss);
  show(at(row.sell - 1, 2)); expect(good("salt").textContent).toContain(P.deal.here);
  if (row.buy > row.sell) { show(at(row.buy, 2)); expect(good("salt").textContent).toContain(P.deal.there("항구이")); }
  expect(good("fish").textContent).toContain(P.deal.unknown);
});

describe("많이 사고팔 때", () => {
  const memo = (v: View, salt: number): View => ({ ...v, ports: v.ports.map((p) => (p.id === "p2" ? { ...p, memo: { n: 0, sell: { salt } } } : p)) });
  it("남는 데까지만 센다", () => {
    expect(gainCount([10, 21, 33], 100, 0)).toBe(3);
    expect(gainCount([10, 21, 33], 12.5, 0)).toBe(2);
    expect(gainCount([10, 21, 33], 10, 0)).toBe(0);
    expect(gainCount([10, 21, 33], 11.5, 9)).toBe(0); // 이미 실은 것까지 팔아야 한다
  });
  it("이득 나는 개수의 단추와 손해라는 말, 마지막 하나의 값이 나온다", () => {
    show(memo(portView(), 16)); one('button[data-act="buy"]', good("salt")).click();
    const b = one('button[data-count="gain"]', good("salt")), n = Number(b.textContent!.match(/(\d+)개/)![1]);
    expect(good("salt").textContent).toContain(P.warnSome(n, "둘째 불빛")); expect(good("salt").textContent).toContain("마지막 1개");
    b.click(); expect(sent).toEqual([{ type: "buy", good: "salt", count: n }]);
  });
  it("이득 단추를 누르면 바로 접혀, 두 번 눌러도 전부 사지 않는다", () => {
    show(memo(portView(), 16)); one('button[data-act="buy"]', good("salt")).click(); one('button[data-count="gain"]', good("salt")).focus(); one('button[data-count="gain"]', good("salt")).click(); expect(document.activeElement, "접혀도 그 물건의 줄에 남는다").toBe(good("salt"));
    expect(q("button[data-count]")).toHaveLength(0); show(memo(portView({ revision: 2 }), 16)); expect(q("button[data-count]")).toHaveLength(0);
    expect(sent).toHaveLength(1);
  });
  it("하나도 남지 않으면 단추 대신 손해라고 말하고, 다 남으면 말하지 않는다", () => {
    show(memo(portView(), 5)); one('button[data-act="buy"]', good("salt")).click();
    expect(q('button[data-count="gain"]')).toHaveLength(0); expect(text()).toContain(P.warnAll("둘째 불빛"));
    show(memo(portView({ revision: 2 }), 500)); expect(q(".warn")).toHaveLength(0);
  });
  it("값이 많이 움직이면 이름표가 바뀐다", () => {
    const v = portView();
    show(withPort(v, { goods: v.port!.goods.map((g) => ({ ...g, swing: g.good === "salt" ? "up" as const : g.good === "tea" ? "down" as const : null })) }));
    expect(good("salt").textContent).toContain(P.dear); expect(good("salt").textContent).not.toContain(P.special);
    expect(good("tea").textContent).toContain(P.cheap); expect(good("fish").textContent).toContain(P.special);
  });
});

it("들은 소문이 있으면 소문이 없다고 하지 않는다", () => {
  show(withPort(portView({ rumors: [{ from: "p1", port: "p2", good: "tea", dir: "up", left: 4, teller: "t3" }] }), { canHear: false })); tab("pub");
  expect(q(".body span").some((e) => e.textContent === LINES.idlePub)).toBe(false);
});
it("큰 배로 바꾸면 안개 앞까지 남은 것을 알린다", () => {
  show(portView({ grade: 2, nearFound: 1 })); tab("yard"); expect(text()).toContain(T.goal.find(1)); expect(text()).toContain(LINES.grade);
});

describe("안개 해역에 나설 때", () => {
  const fogV = (over: Partial<View> = {}, g: Parameters<typeof fogGame>[0] = {}): View => ({ ...makeView(fogGame(g), { cat, blowing: false, codex: [], notices: [], problem: null }), ...over });
  const at = (port: string, o: Parameters<typeof fogGame>[0] = {}) => fogV({ arrivals: 9 }, { place: { at: "port", port, bought: {}, errandTaken: false }, arrivals: 9, ...o });
  const memo = { n: 1, sell: {} };
  it("안개로 갈 수 있는 항구의 시장은 보급이 둘 드는 길도 있다고 말한다", () => {
    show(at("q1")); tab("market"); expect(text()).toContain(P.supplyFog(2)); expect(text()).not.toContain(P.supplyNote);
    show(portView()); tab("market"); expect(text()).toContain(P.supplyNote); expect(text()).not.toContain(P.supplyFog(2));
    show(at("q1", { crew: [{ id: "gull", aboard: true, mood: 3, sailed: 0, tale: 0 }] })); tab("market"); expect(text()).toContain(P.supplyFog(1)); // 보급을 덜 쓰는 선원
  });
  it("보급품을 다섯 항해 몫 넘게 실었으면 넉넉하다고 알린다. 몫은 가장 많이 드는 길로 센다", () => {
    show(portView({ supply: 14 })); tab("market"); expect(text()).toContain(P.supplyMany(14)); expect(text()).not.toContain(P.supplyNote);
    show(portView({ supply: 4 })); tab("market"); expect(text()).toContain(P.supplyNote); expect(text()).not.toContain(P.supplyMany(4));
    show(at("q1", { supply: 14 })); tab("market"); expect(text()).toContain(P.supplyMany(7));
    show(at("q1", { supply: 8 })); tab("market"); expect(text()).toContain(P.supplyFog(2));
  });
  it("몫은 여기서 바로 가는 길만이 아니라 이 배로 갈 수 있는 해역 가운데 가장 많이 드는 곳으로 센다", () => {
    show(portView({ grade: 3, fog: "seen", far: "seen", supply: 8 })); tab("market"); // 가까운 바다로만 이어진 항구, 먼 바다는 넷씩
    expect(text()).not.toContain(P.supplyMany(8)); expect(text()).toContain(P.supplyFar(2, 4));
    show(portView({ grade: 3, fog: "seen", far: "seen", supply: 24, revision: 2 })); expect(text()).toContain(P.supplyMany(6));
  });
  it("보급품을 더 쓰는 길에는 몇 개인지 적고, 처음 나설 때는 갑판장이 챙기라고 한다", () => {
    show(at("p2")); tab("depart"); expect(one('button[data-to="q1"]').textContent).toContain(P.useSupply(2)); expect(one('button[data-to="p1"]').textContent).not.toContain(P.useSupply(1)); expect(text()).toContain(LINES.fogTrip);
    show(at("p2", { memo: { q1: memo } })); expect(text()).not.toContain(LINES.fogTrip);
    show(at("p2", { crew: [{ id: "gull", aboard: true, mood: 3, sailed: 0, tale: 0 }] })); expect(text()).not.toContain(LINES.fogTrip); // 보급을 덜 쓰는 선원
    show(at("p1")); expect(text()).not.toContain(LINES.fogTrip);
  });
  it("첫 안개 항구에서만 항구마다 물건이 다르다고 알린다", () => {
    show(at("q1")); expect(text()).toContain(LINES.fogIn); show(at("q2", { memo: { q1: memo } })); expect(text()).not.toContain(LINES.fogIn); show(at("p2", { memo: { q1: memo } })); expect(text()).not.toContain(LINES.fogIn);
  });
});
describe("큰 배를 산 순간", () => {
  it("조선소의 맨 위에서 축하하고, 해도를 여는 단추를 낸다. 다음 항구에서는 없다", () => {
    vi.useFakeTimers();
    show(portView({}, { money: 5000 })); tab("yard"); q(".body")[0].scrollTop = 300;
    show(portView({ grade: 2, revision: 2 })); expect(q(".body")[0].scrollTop).toBe(0); expect(one(".fanfare").textContent).toContain(P.newShip);
    const chart = one('button[data-act="openChart"]'); expect(chart.textContent).toBe(P.openChart); chart.click(); expect(opened).toEqual(["chart"]); expect(regions).toEqual(["fog"]);
    vi.advanceTimersByTime(3000); expect(q(".fanfare")).toHaveLength(0); expect(q('button[data-act="openChart"]')).toHaveLength(1);
    show(portView({ grade: 2, arrivals: 1 })); expect(q('button[data-act="openChart"]')).toHaveLength(0); vi.useRealTimers();
  });
  it("산 순간 안개 앞 장면이 먼저 떠서 화면을 새로 만들어도, 돌아오면 한 번 축하하고 해도 단추가 있다", () => {
    const make = portScene(); const mount = () => { scene.destroy(); scene = make(env); el = scene.el; document.body.replaceChildren(el); };
    mount(); show(portView({}, { money: 5000 })); mount(); show(portView({ grade: 2, revision: 3 }));
    expect(q(".fanfare")).toHaveLength(1); expect(q('button[data-act="openChart"]')).toHaveLength(1);
    mount(); show(portView({ grade: 2, revision: 3 })); expect(q(".fanfare")).toHaveLength(0); expect(q('button[data-act="openChart"]')).toHaveLength(1); // 해도를 보고 와도
  });
  it("산 단추에 있던 초점은 해도 단추로 간다", () => {
    show(portView({}, { money: 5000 })); tab("yard"); one('button[data-act="upgrade"]').focus();
    show(portView({ grade: 2, revision: 2 })); expect(document.activeElement).toBe(one('button[data-act="openChart"]'));
  });
  it("이미 큰 배로 들어온 항구에서는 축하하지 않는다", () => { show(portView({ grade: 2 })); expect(q(".fanfare")).toHaveLength(0); expect(q('button[data-act="openChart"]')).toHaveLength(0); });
});
it("현상금을 이미 맡았으면 다른 현상금은 막히고 까닭이 보인다", () => {
  const hunt = (id: string) => job({ id, kind: "hunt", foe: "red", cells: 0 });
  const v = portView({ jobs: [hunt("h1")] }); show(withPort(v, { offers: [hunt("h2")] })); tab("pier");
  expect(one('button[data-act="accept"]').disabled).toBe(true); expect(text()).toContain(P.oneHunt);
});

/** 접힌 칸은 빼고 지금 보이는 갑판장의 말과 설명만. */
const says = () => q(".lead, .dim").map((e) => e.textContent).join(" ");
describe("선원 칸", () => {
  const mate = (id: View["crew"][number]["id"], o: Partial<View["crew"][number]> = {}): View["crew"][number] => ({ id, aboard: true, mood: 3, sailed: 0, tale: 0, ...o });
  const pub = (o: Partial<View> = {}, p: Partial<NonNullable<View["port"]>> = {}) => { show(withPort({ ...portView({}, { grade: 2, money: 900 }), ...o }, { guest: null, treat: null, ...p })); tab("pub"); };
  it("작은 배에서는 선원 이야기가 없다", () => {
    show(withPort(portView(), { guest: { id: "star", tale: 0, fee: 0, swap: null } })); tab("pub"); expect(q("[data-guest]")).toHaveLength(0); expect(says()).not.toContain(LINES.crewOpen);
  });
  it("기다리는 사람의 이름, 직책, 하는 말, 재주 둘과 값이 보이고 누르면 태운다", () => {
    pub({}, { guest: { id: "star", tale: 0, fee: 300, swap: null } });
    const c = one('[data-guest="star"]'), t = CREW_TEXT.star; for (const s of [t.name, ROLE_TEXT.pilot, t.hello, t.who, SKILL_TEXT.tack, T.fight.move.tack, P.won(300)]) expect(c.textContent).toContain(s);
    expect(says()).toContain(LINES.crewOpen); one('button[data-act="hire"]', c).click(); expect(sent).toEqual([{ type: "hire", crew: "star" }]);
  });
  it("자리가 찼으면 누가 내리는지 알리고, 돈이 모자라면 막는다", () => {
    pub({ crew: [mate("star")] }, { guest: { id: "gull", tale: 0, fee: 300, swap: "star" } });
    expect(one("[data-guest]").textContent).toContain(P.crew.out(CREW_TEXT.star.name)); expect(one('button[data-act="hire"]').textContent).toContain(P.crew.swap);
    pub({ money: 299 }, { guest: { id: "gull", tale: 0, fee: 300, swap: null } }); expect(one('button[data-act="hire"]').disabled).toBe(true); expect(one("[data-guest]").textContent).toContain(P.poor);
  });
  it("약속 꿈에서는 내릴 사람과 함께한 항해가 남는다고 알린다", () => {
    const promise = { ...portView().captain, dream: "promise" as const }, guest = { id: "gull" as const, tale: 0, fee: 300, swap: "star" as const };
    pub({ crew: [mate("star", { sailed: 8 })], captain: promise }, { guest }); expect(one("[data-guest]").textContent).toContain(`${P.crew.out(CREW_TEXT.star.name)} · ${P.crew.kept(8)}`);
    pub({ crew: [mate("star", { sailed: 8 })] }, { guest }); expect(one("[data-guest]").textContent).not.toContain(P.crew.kept(8));
    pub({ crew: [mate("star")], captain: promise }, { guest }); expect(one("[data-guest]").textContent).not.toContain(P.crew.kept(0));
  });
  it("내렸던 사람은 다시 만난 인사를 한다", () => {
    pub({ crew: [mate("star", { aboard: false, tale: 4 })] }, { guest: { id: "star", tale: 4, fee: 150, swap: null } }); expect(one("[data-guest]").textContent).toContain(TRIP_TEXT.speed(TRIPS.speed[2]));
    pub({ crew: [mate("star", { aboard: false })] }, { guest: { id: "star", tale: 0, fee: 150, swap: null } }); expect(one("[data-guest]").textContent).toContain(TRIP_TEXT.speed(TRIPS.speed[1]));
    expect(one("[data-guest]").textContent).toContain(CREW_TEXT.star.back); expect(q("[data-mate]")).toHaveLength(0);
    pub({}, { guest: { id: "star", tale: 4, fee: 150, swap: null } }); expect(one("[data-guest]").textContent).toContain(TRIP_TEXT.speed(TRIPS.speed[2])); // 앞 선장에게 다 들려준 사람
  });
  it("우리 선원의 사기가 보이고, 풀이 죽었으면 못 쓴다고 적는다. 말은 한 사람만 한다", () => {
    pub({ crew: [mate("star", { mood: 0 }), mate("coin")] });
    const [a, b] = q("[data-mate]"); expect(q(".bar .on", a)).toHaveLength(0); expect(q(".bar .on", b)).toHaveLength(3); expect(a.textContent).toContain(P.crew.down); expect(q(".warn", b)).toHaveLength(0);
    expect(q(".who > .sr", a).map((n) => n.textContent)).toEqual([` 사기 0/${RULES.crew.mood}`]);
    expect(q(".who > .sr", b).map((n) => n.textContent)).toEqual([` 사기 3/${RULES.crew.mood}`]);
    expect(one(".who > .bar", b).getAttribute("aria-hidden")).toBe("true");
    expect(q("[data-mate] .said")).toHaveLength(1); expect(text()).toContain(P.crew.ours(2)); expect(says()).toContain(LINES.moodLow);
  });
  it("한턱내면 그 정박에만 고맙다는 말이 남는다", () => {
    pub({ crew: [mate("star")] }, { treat: 40 }); expect(one('button[data-act="treat"]').textContent).toContain(P.won(40));
    one('button[data-act="treat"]').click(); expect(sent).toEqual([{ type: "treat" }]);
    const poor = () => q("[data-treat-poor]").map((e) => e.textContent); expect(poor()).toEqual([]);
    pub({ crew: [mate("star")], money: 39 }, { treat: 40 }); expect(one('button[data-act="treat"]').disabled).toBe(true); expect(poor()).toEqual([P.poor]); pub({ crew: [mate("star")] }, { treat: 40 });
    pub({ crew: [mate("star", { mood: 5 })], revision: 2 }); expect(q('button[data-act="treat"]')).toHaveLength(0); expect(LINES.treat.some((s) => says().includes(s))).toBe(true);
    pub({ crew: [mate("star", { mood: 5 })], revision: 3, arrivals: 9 }); expect(LINES.treat.some((s) => says().includes(s))).toBe(false);
  });
});

describe("배 바꾸기", () => {
  const yard = (o: Partial<View> = {}, ships: NonNullable<View["port"]>["ships"] = [{ id: "trade", cost: 3000 }, { id: "swift", cost: 3000 }]) => { show(withPort({ ...portView({}, { grade: 2, money: 3500 }), ...o }, { ships })); tab("yard"); };
  it("배를 파는 항구에만 있고, 펼치면 생김새와 특징과 값이 나온다", () => {
    yard({}, []); expect(q('[data-slot="ship"]')).toHaveLength(0);
    yard(); expect(one('[data-slot="ship"]').textContent).toContain(SHIP_TEXT.plain.name); expect(says()).toContain(LINES.shipOpen);
    one('[data-slot="ship"]').click(); expect(q("[data-kind]").map((e) => e.dataset.kind)).toEqual(["trade", "swift"]);
    const t = one('[data-kind="trade"]'); for (const s of [SHIP_TEXT.trade.name, SHIP_TEXT.trade.line, P.cells(7), P.won(3000)]) expect(t.textContent).toContain(s);
    one('button[data-act="buyShip"]', t).click(); expect(sent).toEqual([{ type: "buyShip", ship: "trade" }]);
  });
  it("짐이 안 들어가거나 돈이 모자라면 까닭을 적고 막는다", () => {
    yard({ cells: { used: 12, max: 12 } }); one('[data-slot="ship"]').click(); // 쾌속선은 세 칸이 적다
    expect(one('[data-kind="swift"]').textContent).toContain(P.noFit); expect(one('button[data-act="buyShip"]', one('[data-kind="swift"]')).disabled).toBe(true); expect(one('button[data-act="buyShip"]', one('[data-kind="trade"]')).disabled).toBe(false);
    yard({ money: 100, revision: 2 }); expect(one('[data-kind="trade"]').textContent).toContain(P.poor);
  });
  it("바꾸면 새 배의 이름으로 축하한다", () => { yard(); yard({ ship: "swift", revision: 2 }); expect(one(".fanfare").textContent).toContain(SHIP_TEXT.swift.name); });
});

describe("돛 물감", () => {
  const yard = (o: Partial<View> = {}, dye: number | null = 1200) => { show(withPort({ ...portView({}, { grade: 2, money: 3500 }), ...o }, { id: "tea", yard: [], dye })); tab("yard"); };
  const rows = () => q("[data-dye]").map((e) => e.dataset.dye), row = (id: string) => one(`[data-dye="${id}"]`);
  it("살 것도 가진 것도 없으면 없고, 부품을 다 샀으면 펼쳐 둔다", () => {
    yard({}, null); expect(q('[data-slot="dye"]')).toHaveLength(0);
    yard({ revision: 2, arrivals: 9 }); expect(rows()).toEqual(["tea"]); expect(says()).toContain(LINES.dyeOpen);
    for (const s of [DYE_TEXT.tea.name, DYE_TEXT.tea.line, P.dye.buy, P.won(1200)]) expect(row("tea").textContent).toContain(s);
    one('button[data-act="dye"]', row("tea")).click(); expect(sent).toEqual([{ type: "buyDye" }]);
  });
  it("연결이 끊기면 접는 단추도 물감도 막는다", () => { yard(); scene.update(withPort({ ...portView({}, { grade: 2, money: 3500 }), revision: 2 }, { id: "tea", yard: [], dye: 1200 }), false); expect(one('[data-slot="dye"]').disabled).toBe(true); expect(one('button[data-act="dye"]').disabled).toBe(true); });
  it("펼치면 숨은 안내 글이 아니라 보이는 첫 물감까지 내린다", () => {
    const seen: [Element, unknown][] = [], was = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element, o?: unknown) { seen.push([this, o]); };
    try {
      yard({ dyes: { on: "lamp", owned: ["salt", "lamp"] } }); // 가진 물감이 있고 이번에 칠하지 않았으면 안내 글은 숨는다
      const fold = one('button[data-slot="dye"]');
      if (fold.getAttribute("aria-expanded") === "true") fold.click();
      seen.length = 0; fold.click();
      expect(seen[0]).toEqual([row("tea"), { block: "nearest" }]);
    } finally { Element.prototype.scrollIntoView = was; }
  });
  it("돈이 모자라면 막고 까닭을 적는다", () => { yard({ money: 1199 }); expect(one('button[data-act="dye"]', row("tea")).disabled).toBe(true); expect(row("tea").textContent).toContain(P.poor); });
  it("가진 물감은 최근 것부터 나오고, 맨 끝의 처음 돛으로 돌아갈 수 있다", () => {
    yard({ dyes: { on: "lamp", owned: ["salt", "lamp"] } }); expect(rows()).toEqual(["tea", "lamp", "salt", ""]);
    expect(row("lamp").textContent).toContain(P.dye.on); expect(q('[data-dye="lamp"] button[data-act="dye"]')).toHaveLength(0);
    one('button[data-act="dye"]', row("salt")).click(); expect(sent).toEqual([{ type: "wearDye", dye: "salt" }]);
    yard({ dyes: { on: "lamp", owned: ["salt", "lamp"] }, revision: 2 }); one('button[data-act="dye"]', row("")).click(); expect(sent.at(-1)).toEqual({ type: "wearDye", dye: null });
  });
  it("막 물들인 정박에만 새 돛 이야기를 한다", () => {
    const log: View["log"] = [{ k: "dye", dye: "salt", n: 9, at: 1 }], dyes = { on: "salt", owned: ["salt"] };
    yard({ arrivals: 9, log, dyes }); expect(says()).toContain(LINES.dyeNew);
    yard({ arrivals: 9, log, dyes: { on: null, owned: ["salt"] }, revision: 3 }); expect(says()).not.toContain(LINES.dyeNew); // 도로 지웠으면 말하지 않는다
    yard({ arrivals: 10, log, dyes, revision: 2 }); expect(says()).not.toContain(LINES.dyeNew); expect(says()).not.toContain(LINES.dyeOpen);
  });
});

describe("항구의 주인", () => {
  const pier = (standing: "hostile" | "cold" | "plain" | "warm" | "kin", rep: Partial<View["rep"]> = {}, offers: Job[] = []) => { show(withPort({ ...portView({}, { grade: 2 }), rep: { blue: 0, lamp: 0, red: 0, ...rep } }, { owner: { id: "blue", standing }, offers })); tab("pier"); };
  it("작은 배에서는 없고, 큰 배부터 이름 앞의 깃발과 부두의 줄로 보인다", () => {
    show(portView()); tab("pier"); expect(q("[data-owner]")).toHaveLength(0); expect(q(".hud .flag")).toHaveLength(0);
    pier("plain"); expect(one(".hud .flag").textContent).toContain(FACTION_TEXT.blue.name); expect(one("[data-owner]").textContent).toContain(LINES.repOpen);
  });
  it("사이에 따라 말과 표시가 달라진다", () => {
    pier("warm", { blue: 35 }); for (const s of [STANDING_TEXT.warm, LINES.warm]) expect(one("[data-owner]").textContent).toContain(s);
    pier("hostile", { blue: -50 }); for (const s of [STANDING_TEXT.hostile, LINES.hostile]) expect(one("[data-owner]").textContent).toContain(s);
  });
  it("편드는 의뢰에는 좋아할 쪽과 싫어할 쪽이 붙는다", () => {
    pier("plain", { blue: 3 }, [job({ id: "o1", side: { up: "blue", down: "red" } })]);
    for (const s of [P.likes(FACTION_TEXT.blue.name), P.dislikes(FACTION_TEXT.red.name), LINES.side]) expect(text()).toContain(s);
    pier("plain", { blue: 3 }, [job({ id: "o1" })]); expect(says()).not.toContain(LINES.side);
  });
});
