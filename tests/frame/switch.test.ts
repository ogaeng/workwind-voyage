// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mountApp, type Env, type Scene, type Scenes } from "../../frame/app";
import { createCopy } from "../../frame/copy";
import { createScenes } from "../../frame/scenes";
import { readBundle } from "../../shared/copy/bundle";
import { LOCALES, type Locale } from "../../shared/copy/locale";
import type { FromFrame, LanguageState } from "../../shared/frame-protocol";
import { applyAction } from "../../shared/game/act";
import { startFight } from "../../shared/game/fight";
import { rng } from "../../shared/game/rng";
import { RULES } from "../../shared/game/rules";
import { storyOf } from "../../shared/game/story";
import { makeView } from "../../shared/game/view";
import { language } from "../../shared/generated/language";
import { savedStateSchema, type Cell, type Game, type Past, type View } from "../../shared/schema";
import { locales } from "../../server/generated/locales";
import { portView, seaView } from "../helpers/view";
import { testCatalog as cat } from "../helpers/catalog";
import { atSea, captain, event, game } from "../helpers/game";
import { atOff, offCatalog } from "../helpers/off";

const switchOrder = [...LOCALES.slice(1), "ko"] as const;

function install(scenes: Scenes) {
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  const send = vi.fn();
  const app = mountApp(root, send, scenes);
  let requestId = 0, applied: Locale | null = null;
  const settings = (next: Partial<LanguageState> = {}, request = ++requestId) => {
    app.receive({ type: "languageState", generation: 1, requestId: request, state: {
      applied, setting: { status: "ready", locale: applied, revision: String(request) }, recommended: "ko", draft: applied ?? "ko",
      open: false, pending: null, temporary: null, issue: null, online: true, ...next,
    } });
  };
  const choose = (locale: Locale, open = false) => {
    settings({ pending: locale, draft: locale, open });
    app.receive({ type: "languageData", generation: 1, requestId, locale, json: locales[locale] });
    applied = locale;
    settings({ open }, requestId);
  };
  const show = (view: View, online = true) => app.receive({ type: "state", view, online });
  const el = <T extends HTMLElement = HTMLElement>(q: string) => root.querySelector<T>(q)!;
  return { app, send, choose, settings, show, el };
}

beforeEach(() => {
  vi.useFakeTimers();
  for (const [k, value] of [["innerWidth", 393], ["innerHeight", 659]] as const) Object.defineProperty(window, k, { value, configurable: true });
});
afterEach(() => { document.body.replaceChildren(); vi.useRealTimers(); });

it("종료한 창은 늦은 언어 자료에 응답하거나 새 창의 언어와 초점을 바꾸지 않는다", () => {
  const old = install(createScenes());
  old.choose("ko");
  old.show(portView());
  old.app.destroy();
  const current = install(createScenes());
  try {
    current.choose("en");
    current.show(portView());
    const trigger = current.el<HTMLButtonElement>("[data-act=language]");
    trigger.focus();
    old.send.mockClear();
    old.choose("ja", true);
    old.app.render();
    expect(old.send).not.toHaveBeenCalled();
    expect(document.documentElement.lang).toBe("en");
    expect(document.activeElement).toBe(trigger);
  } finally { current.app.destroy(); }
});
it("한 번 표시한 항해와 옆 칸을 유지하며 언어만 바꾼다", () => {
  Object.defineProperty(window, "innerWidth", { value: 1280, configurable: true });
  let env: Env;
  const refreshed: [string, number, boolean][] = [];
  const seen: Record<string, number> = {};
  const destroyed = vi.fn();
  const make = (name: string) => (e: Env): Scene => {
    env = e;
    const el = document.createElement("section"), title = document.createElement("h2"), input = document.createElement("input");
    el.dataset.scene = name;
    el.append(title, input);
    const render = (v: View) => { seen[name] = v.sea!.sailedMs; title.textContent = e.copy.T.buttons.chart; };
    return {
      el, destroy: destroyed, update: render, progress: v => { seen[name] = v.sea!.sailedMs; },
      refresh(v, online) { refreshed.push([name, e.copyRevision, online]); expect(v.sea!.sailedMs).toBe(seen[name]); },
    };
  };
  const { send, choose, show, el } = install({ sea: make("sea"), chart: make("chart") } as Scenes);
  choose("ko");
  show(seaView({ blowing: true, revision: 8 }));
  el<HTMLButtonElement>('[data-open="chart"]').click();
  const sea = el('[data-scene="sea"]'), chart = el('[data-scene="chart"]'), input = el<HTMLInputElement>('[data-scene="chart"] input');
  input.value = "조합 중 이름";
  input.focus();
  input.setSelectionRange(2, 4);
  input.dispatchEvent(new Event("compositionstart", { bubbles: true }));
  chart.scrollTop = 76;
  vi.advanceTimersByTime(600);
  expect(seen.chart).toBe(500);
  expect(env!.act({ type: "enter" })).toBe(true);
  send.mockClear();
  for (const [i, locale] of switchOrder.entries()) {
    choose(locale);
    expect(refreshed.slice(-2)).toEqual([["sea", i + 2, true], ["chart", i + 2, true]]);
    expect(el('[data-scene="sea"]')).toBe(sea);
    expect(el('[data-scene="chart"]')).toBe(chart);
    expect(el('[data-scene="chart"] input')).toBe(input);
    expect(document.activeElement).toBe(input);
    expect([input.value, input.selectionStart, input.selectionEnd, chart.scrollTop]).toEqual(["조합 중 이름", 2, 4, 76]);
    expect(env!.act({ type: "enter" })).toBe(false);
  }
  expect(refreshed).toHaveLength(2 * switchOrder.length);
  expect(destroyed).not.toHaveBeenCalled();
  expect(el(".wipe")).toBeNull();
  expect(send.mock.calls.map(([message]) => message.type)).toEqual(switchOrder.map(() => "languageResult"));
  vi.advanceTimersByTime(400);
  expect(seen.chart).toBe(1000);
});

it("호스트가 설정을 A에서 B로 바꿨다가 B의 검사 결과를 받기 전에 A로 돌리면 A를 유지한다", () => {
  const { app, choose, show, settings, send, el } = install(createScenes());
  choose("ko");
  show(portView());
  const port = el('[data-scene="port"]');
  const chart = el<HTMLButtonElement>('[data-open="chart"]');
  const applyEnglish = (requestId: number) => app.receive({ type: "languageData", generation: 1, requestId, locale: "en", json: locales.en });

  send.mockClear();
  settings({ pending: "en", setting: { status: "ready", locale: "en", revision: "2" } });
  applyEnglish(2);
  expect(send).toHaveBeenCalledExactlyOnceWith({ type: "languageResult", generation: 1, requestId: 2, locale: "en", ok: true });
  expect(document.documentElement.lang).toBe("ko");
  expect(chart.textContent).toBe(createCopy(readBundle(locales.ko, "ko")).T.buttons.chart);
  settings({ setting: { status: "ready", locale: "ko", revision: "3" } });
  applyEnglish(2);
  expect(send).toHaveBeenCalledTimes(1);
  expect(document.documentElement.lang).toBe("ko");
  expect(el('[data-scene="port"]')).toBe(port);

  settings({ pending: "en", setting: { status: "ready", locale: "en", revision: "4" } });
  applyEnglish(4);
  expect(document.documentElement.lang).toBe("ko");
  settings({ applied: "en", setting: { status: "ready", locale: "en", revision: "4" } }, 4);
  expect(document.documentElement.lang).toBe("en");
  expect(el('[data-scene="port"]')).toBe(port);
});

it("실제 항구 탭과 남아 있는 절전 알림은 바뀐 언어로 표시하고 알림 시간을 늘리지 않는다", () => {
  const { choose, show, el, send } = install(createScenes());
  choose("ko");
  const title = "{n}$&</script><b>";
  show(portView({ notices: [{ kind: "done", agentId: "title", title }, { kind: "done", agentId: "null", title: null }] }));
  el<HTMLButtonElement>('[data-good="salt"] [data-act="buy"]').click();
  const count = el<HTMLButtonElement>('[data-good="salt"] button[data-count="1"]');
  const port = el('[data-scene="port"]'), tab = el<HTMLButtonElement>('[data-tab="market"]');
  count.focus();
  const saver = el<HTMLButtonElement>('[data-act="saver"]');
  saver.click();
  vi.advanceTimersByTime(1000);
  send.mockClear();
  for (const locale of switchOrder) {
    choose(locale);
    const { T } = createCopy(readBundle(locales[locale], locale));
    expect(el('[data-scene="port"]')).toBe(port);
    expect(el('[data-tab="market"]')).toBe(tab);
    expect(tab.getAttribute("aria-pressed")).toBe("true");
    expect(el('[data-good="salt"] button[data-count="1"]')).toBe(count);
    expect(count.closest("[hidden]")).toBeNull();
    expect(document.activeElement).toBe(count);
    expect(el(".toast").textContent).toBe(T.buttons.saverOn);
    expect(el("footer span").textContent).toBe(T.notice.done(title, 1));
    expect(el("footer span").childElementCount).toBe(0);
    expect(el('[data-act="language"]').getAttribute("aria-label")).toBe(language[locale].title);
  }
  expect(send.mock.calls.map(([message]) => message.type)).toEqual(switchOrder.map(() => "languageResult"));
  vi.advanceTimersByTime(1199);
  expect(el(".toast").textContent).not.toBe("");
  vi.advanceTimersByTime(1);
  expect(el(".toast").textContent).toBe("");
  show(portView({ notices: [{ kind: "done", agentId: "null", title: null }] }));
  const { T } = createCopy(readBundle(locales.ko, "ko"));
  expect(el("footer span").textContent).toBe(T.notice.done(T.untitled, 0));
});

it("같은 씨앗에서 시장 수량·비용과 전투 결과 및 저장 상태는 언어를 바꿔도 같다", () => {
  const market = game({ money: 500 });
  const fight = atSea({ fight: startFight(market, "gunner", 0, rng(market.seed)), events: [event({ id: "b-gunner", state: "done", choice: 0 })] });
  const viewOf = (g: Game) => makeView(g, { cat, blowing: false, codex: [], notices: [], problem: null });
  const view = viewOf(market), cost = view.port!.goods.find(({ good }) => good === "salt")!.buyTotals[4];
  const ctx = { cat, now: 9 };
  const save = (g: Game) => savedStateSchema.parse({ version: 5, game: g, codex: [], tales: {}, captains: [], clock: { at: 0, agents: {}, titles: {} }, notices: [] });
  const expectedBuy = { type: "buy", good: "salt", count: 5 } as const;
  const expectedMove = { type: "fight", move: "iron" } as const;
  const expectedTrade = applyAction(market, expectedBuy, market.revision, ctx);
  const expectedFight = applyAction(fight, expectedMove, fight.revision, ctx);
  expect(expectedTrade.goods.salt).toBe(5);
  expect(expectedTrade.money).toBe(market.money - cost);
  expect(viewOf(expectedFight).sea?.fight?.turn).toBe(1);
  const { app, choose, show, el, send } = install(createScenes());
  for (const locale of LOCALES) {
    choose(locale);
    show(view);
    const buySelector = '[data-good="salt"] [data-act="buy"]';
    const countSelector = '[data-good="salt"] button[data-count="5"]';
    // Returning to port creates a new market; open the quantity chooser before buying.
    el<HTMLButtonElement>(buySelector).click();
    const button = el<HTMLButtonElement>(countSelector);
    const copy = createCopy(readBundle(locales[locale], locale));
    const P = copy.T.port;
    expect(button.closest("[hidden]"), locale).toBeNull();
    expect(button.disabled, locale).toBe(false);
    expect(button.getAttribute("aria-label"), locale).toBe(P.tradeLabel(copy.GOOD_TEXT.salt.name, P.pieces(5), P.won(cost)));
    const applySent = (g: Game, button: HTMLButtonElement) => {
      send.mockClear();
      button.click();
      const [message] = send.mock.lastCall as [FromFrame];
      if (message.type !== "action") throw Error(`Expected action: ${locale}`);
      expect(send).toHaveBeenCalledOnce();
      app.unlock();
      return [message.action, save(applyAction(g, message.action, message.revision, ctx))] as const;
    };
    expect(applySent(market, button), locale).toEqual([expectedBuy, save(expectedTrade)]);
    show(viewOf(fight));
    const move = el<HTMLButtonElement>('button[data-move="iron"]');
    expect(move.closest("[hidden]"), locale).toBeNull();
    expect(move.disabled, locale).toBe(false);
    expect(applySent(fight, move), locale).toEqual([expectedMove, save(expectedFight)]);
  }
});

it("한 수를 마친 전투에서 일본어로 바꿔도 턴과 행동 단추, 초점을 유지한다", () => {
  const { app, choose, show, el, send } = install(createScenes());
  const start = game();
  const fight = atSea({
    fight: startFight(start, "gunner", 0, rng(start.seed)),
    events: [event({ id: "b-gunner", state: "done", choice: 0 })],
  });
  const view = { cat, blowing: false, codex: [], notices: [], problem: null };
  choose("ko");
  show(makeView(fight, view));
  el<HTMLButtonElement>('button[data-move="iron"]').click();
  const [sent] = send.mock.lastCall as [FromFrame];
  expect(sent).toMatchObject({ type: "action", action: { type: "fight", move: "iron" } });
  if (sent.type !== "action") throw Error("Expected fight action");
  const advanced = makeView(applyAction(fight, sent.action, sent.revision, { cat, now: 9 }), view);
  const turn = advanced.sea!.fight!;
  expect(turn).toMatchObject({ turn: 1, end: null });
  show(advanced);
  app.unlock();

  const scene = el('[data-scene="fight"]');
  const enabled = () => [...scene.querySelectorAll<HTMLButtonElement>("button[data-move]")]
    .filter((button) => !button.disabled && !button.closest("[hidden]"));
  const moves = enabled();
  expect(moves.map(({ dataset }) => dataset.move).sort()).toEqual([...turn.can].sort());
  const focused = el<HTMLButtonElement>('button[data-move="iron"]');
  expect(moves).toContain(focused);
  focused.focus();
  const ko = createCopy(readBundle(locales.ko, "ko")).T.fight;
  const ja = createCopy(readBundle(locales.ja, "ja")).T.fight;
  const hud = el('[data-scene="fight"] .hud');
  const before = ko.turn(2, RULES.fight.turns), after = ja.turn(2, RULES.fight.turns);
  expect(hud.textContent).toContain(before);
  expect(focused.firstElementChild?.textContent).toBe(ko.move.iron);

  send.mockClear();
  choose("ja");
  expect(document.documentElement.lang).toBe("ja");
  expect(el('[data-scene="fight"]')).toBe(scene);
  expect(el<HTMLButtonElement>('button[data-move="iron"]')).toBe(focused);
  expect(document.activeElement).toBe(focused);
  expect(enabled().map(({ dataset }) => dataset.move)).toEqual(moves.map(({ dataset }) => dataset.move));
  expect(hud.textContent).toContain(after);
  expect(hud.textContent).not.toContain(before);
  expect(focused.firstElementChild?.textContent).toBe(ja.move.iron);
  expect(send.mock.calls.map(([message]) => message.type)).toEqual(["languageResult"]);
});

it.each([
  ["far", "z1", "isles"], ["off", "starnet", "offmap"],
] as const)("일본어로 바꿔도 %s 탐사판 양끝의 선택과 가로 위치를 지킨다", (region, port, board) => {
  const { choose, show, el, send } = install(createScenes());
  const docked = atOff(port, { captain: captain({ dream: "chart" }), supply: 20 });
  const g = { ...docked, sea: { ...docked.sea, ports: docked.sea.ports.map((p) => p.id === "dewfall" ? { ...p, cell: [6, 3] as Cell } : p) } };
  choose("ko");
  show(makeView(g, { cat: offCatalog, blowing: false, codex: [], notices: [], problem: null }));
  el<HTMLButtonElement>('[data-open="chart"]').click();
  el<HTMLButtonElement>(`[data-region="${region}"]`).click();
  el<HTMLButtonElement>('[data-mode="isles"]').click();
  const scroll = el(`[data-${board}] .map-scroll`);
  const selected = (cell: string) => el<HTMLButtonElement>(`[data-${board}] [data-cell="${cell}"]`);
  for (const [coordinate, offset, locale] of [["0,0", 0, "ja"], ["7,5", 144, "ko"]] as const) {
    const cell = selected(coordinate);
    cell.click();
    cell.focus();
    scroll.scrollLeft = offset;
    const label = cell.getAttribute("aria-label");
    send.mockClear();
    choose(locale);
    expect(selected(coordinate)).toBe(cell);
    expect(cell.getAttribute("aria-pressed")).toBe("true");
    expect(cell.getAttribute("aria-label")).not.toBe(label);
    expect(document.activeElement).toBe(cell);
    expect(scroll.scrollLeft).toBe(offset);
    expect(send.mock.calls.map(([message]) => message.type)).toEqual(["languageResult"]);
  }
});

it("일본어로 바꿔도 펼친 회고와 당시 섬 이름, 초점을 유지한다", () => {
  const { choose, show, el, send } = install(createScenes());
  const past: Past = {
    n: 1, name: "Former Captain", dream: "trade", done: { choice: 0 }, since: 0, until: 1, arrivals: 2, start: "salt",
    tone: 2, look: { ship: "plain", sail: "sail-plain", dye: null, grade: 1 }, crew: [], heir: null, found: ["rapids"],
    best: 100, grown: [], names: [{ id: "rapids", name: "First Island", cell: [4, 0] }], beaten: [], fought: null,
  };
  const view = portView({}, { captain: captain({ n: 2 }) });
  choose("ko");
  show({ ...view, captain: { ...view.captain, past: [past] } });
  el<HTMLButtonElement>('[data-open="log"]').click();
  el<HTMLButtonElement>('[data-part="captain"]').click();
  const row = el('[data-past="1"]'), fold = el<HTMLButtonElement>('[data-past="1"] button.fold');
  fold.click();
  fold.focus();
  send.mockClear();
  choose("ja");
  const copy = createCopy(readBundle(locales.ja, "ja"));
  expect(el('[data-past="1"]')).toBe(row);
  expect(document.activeElement).toBe(fold);
  expect(fold.getAttribute("aria-expanded")).toBe("true");
  expect([...row.querySelectorAll("p")].map(({ textContent }) => textContent)).toEqual(storyOf(past, copy, [past]));
  expect(row.textContent).toContain("First Island");
  expect(send.mock.calls.map(([message]) => message.type)).toEqual(["languageResult"]);
});

it("언어창은 전체 화면 메뉴 위에서도 입력을 막고 취소하면 메뉴와 초점을 되돌린다", () => {
  const { choose, show, el, settings, send } = install(createScenes());
  choose("ko");
  show(portView());
  el<HTMLButtonElement>('[data-open="log"]').click();
  const log = el('[data-scene="log"]'), globe = el<HTMLButtonElement>('[data-act="language"]');
  expect(globe.closest("[hidden]")).toBeNull();
  expect(el('[data-act="saver"]').closest("[hidden]")).not.toBeNull();
  const back = el<HTMLButtonElement>('[data-act="back"]');
  back.focus();
  globe.click();
  settings({ open: true });
  const modal = el('[data-language-dialog]');
  expect(modal.contains(document.activeElement)).toBe(true);
  back.click();
  expect(el('[data-scene="log"]')).toBe(log);
  const key = (key: string, isComposing = false, shiftKey = false) =>
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, isComposing, shiftKey, bubbles: true, cancelable: true }));
  key("Tab", false, true);
  expect(document.activeElement).toBe(el('[data-intent="cancel"]'));
  key("Tab");
  expect(document.activeElement).toBe(el('input[value="ko"]'));
  send.mockClear();
  key("Escape", true);
  expect(send).not.toHaveBeenCalled();
  key("Escape");
  expect(send).toHaveBeenCalledOnce();
  expect(send.mock.calls[0][0].intent).toBe("cancel");
  expect(el('[data-scene="log"]')).toBe(log);
  settings({ open: false });
  expect(document.activeElement).toBe(back);
});

it("이름을 조합하는 동안 지구본은 초점을 빼앗지 않고 조합 종료 뒤 한 번만 연다", async () => {
  const { choose, show, el, settings, send } = install(createScenes());
  choose("ko");
  show(portView());
  const scene = el('[data-scene="port"]');
  const input = document.createElement("input");
  scene.append(input);
  const typed = language.ja.self;
  input.value = typed;
  input.focus();
  input.setSelectionRange(1, 2);
  input.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
  const globe = el<HTMLButtonElement>('[data-act="language"]');
  send.mockClear();

  const pointer = new PointerEvent("pointerdown", { bubbles: true, cancelable: true });
  const mouse = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
  expect(globe.dispatchEvent(pointer)).toBe(false);
  expect(globe.dispatchEvent(mouse)).toBe(false);
  globe.click();
  globe.click();
  expect(send).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(input);
  expect(el("[data-language-dialog]").closest("[hidden]")).not.toBeNull();
  expect([input.value, input.selectionStart, input.selectionEnd]).toEqual([typed, 1, 2]);

  input.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true }));
  expect(send).not.toHaveBeenCalled();
  await Promise.resolve();
  expect(send).toHaveBeenCalledExactlyOnceWith({ type: "languageIntent", generation: 1, requestId: 1, intent: "open" });
  settings({ open: true });
  expect(el("[data-language-dialog]").contains(document.activeElement)).toBe(true);
  choose("ja");
  expect(document.documentElement.lang).toBe("ja");
  expect(document.activeElement).toBe(input);
  expect([input.value, input.selectionStart, input.selectionEnd]).toEqual([typed, 1, 2]);
});

it("언어창이 열린 동안 은퇴하면 취소 뒤 없어진 단추 대신 새 장면에 초점을 둔다", () => {
  const { choose, show, el, settings, send } = install(createScenes());
  choose("ko");
  const before = portView({ revision: 3 });
  show(before);
  const tab = el<HTMLButtonElement>('[data-tab="pier"]');
  tab.focus();
  settings({ open: true });
  const modal = el("[data-language-dialog]");
  expect(modal.contains(document.activeElement)).toBe(true);
  show(portView({ revision: 4, captain: { ...before.captain, n: 2 } }));
  expect(tab.isConnected).toBe(false);
  expect(modal.contains(document.activeElement)).toBe(true);
  send.mockClear();
  el<HTMLButtonElement>('[data-intent="cancel"]').click();
  settings({ open: false });
  expect(document.activeElement).toBe(el('[data-scene="port"]'));
  expect(send.mock.calls.map(([m]) => m.intent)).toEqual(["cancel"]);
});
