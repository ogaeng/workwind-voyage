import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import type * as Esbuild from "esbuild";
import { paint, type IconName } from "../../frame/draw/icons";
import { CATALOG } from "../../shared/content";
import { parts, render, type Values } from "../../shared/copy/format";
import { patternFor, type Value } from "../../shared/copy/patterns";
import { renderStoryKo, storyKo } from "../../shared/copy/story-ko";
import { canMove, guess, startFight } from "../../shared/game/fight";
import { dealOf, jobNeed, worthCount } from "../../shared/game/hints";
import { GOODS, MOVES, RULES, TRIPS } from "../../shared/game/rules";
import { newGame } from "../../shared/game/sea";
import { makeView } from "../../shared/game/view";
import { language } from "../../shared/generated/language";
import type { Fight, Move, View } from "../../shared/schema";
import type { BriefRow } from "./brief";
import { exhaustedName, placeNames } from "./place-names";
import { loadTranslations, type Scope, type Target, type TranslationSet } from "./translations";

type Attrs = Record<string, string | boolean>;
type Element = [tag: string, cls: string, attrs: Attrs, children: Child[]];
type Child = Element | string;

function el(tag: string, cls = "", attrs: Attrs = {}, ...children: Child[]): Element {
  return [tag, cls, attrs, children];
}

// aria-disabled keeps the real button dimensions and reading order without implying a working action.
function button(cls: string, attrs: Attrs, ...children: Child[]): Element {
  return el("button", cls, { type: "button", "aria-disabled": "true", ...attrs }, ...children);
}

function illustration(name: IconName, size = 20, cls = "ico"): Element {
  const paths = new Map<string, string>();
  const pen = {
    fillStyle: "",
    fillRect(x: number, y: number, w: number, h: number) {
      const color = this.fillStyle;
      paths.set(color, `${paths.get(color) ?? ""}M${x} ${y}h${w}v${h}h${-w}z`);
    },
  };
  paint(pen as CanvasRenderingContext2D, name);
  return el("svg", cls, { "data-icon": name, width: String(size), height: String(size), viewBox: "0 0 10 10", "shape-rendering": "crispEdges", "aria-hidden": "true" },
    ...Array.from(paths, ([fill, d]) => el("path", "", { fill, d })));
}

type SceneOptions = { hud?: Element; tabs?: Element; sides?: Element; extra?: Element[]; backdrop?: boolean };

const enterTitle = "{n}$&<b></script> · " + "0123456789 ".repeat(8).trimEnd();
const enteredName = "{n}$&<b>";
const longName = "별빛을따라가는섬";
const hideArt = { "aria-hidden": "true" };
const icons = { hull: "heart", sail: "sail", crew: "crew" } as const;

export function preview(locale: "ko" | Target, rows: readonly BriefRow[], scope: Scope, data?: TranslationSet): string {
  const set = locale === "ko" ? undefined : data ?? loadTranslations(locale, rows, scope);
  const selected = rows.filter((row) => scope === "all" || row.pilot);
  const values = new Map<string, Value>();
  for (const { key, ko } of selected) {
    const value = locale === "ko" ? ko : set?.values.get(key);
    if (value === undefined) throw new Error(`${locale}: Missing preview copy ${key}`);
    values.set(key, value);
  }
  const exceptions = set?.places ?? [];
  const names = placeNames(locale, values, exceptions);
  const has = (key: string) => values.has(key);
  function pattern(key: string, slots: Values = {}, rawCounts: Record<string, number> = {}): string {
    const value = values.get(key);
    if (value === undefined) throw new Error(`${locale}: Missing preview copy ${key}`);
    return typeof value === "string" ? value : patternFor(value, {
      ...Object.fromEntries(Object.entries(slots).filter((entry): entry is [string, number] => typeof entry[1] === "number")),
      ...rawCounts,
    });
  }
  function copy(key: string, slots: Values = {}, rawCounts?: Record<string, number>): string {
    const template = pattern(key, slots, rawCounts);
    return Object.keys(slots).length === 0 ? template : render(template, slots);
  }
  function money(amount: number): string {
    return copy("ui/money", { amount: amount.toLocaleString(locale === "ko" ? "en-US" : locale) });
  }
  function portKey(id: string, known: boolean): string {
    return `ports/${id}/${known ? "name" : "dim"}`;
  }
  function short(key: string): string {
    return set?.short.get(key) ?? copy(key);
  }
  function labeled(key: string): Attrs {
    const full = copy(key);
    return { "aria-label": full, title: full };
  }
  function pictureButton(key: string, icon: IconName, attrs: Attrs): Element {
    const full = copy(key), brief = short(key);
    const compact = brief !== full;
    return button("", { ...attrs, "aria-label": full, "data-tool-short": compact }, illustration(icon),
      el("span", "tool-label", {}, full), ...(compact ? [el("span", "tool-short", hideArt, brief)] : []));
  }
  const languageKey = "ui/language/title";
  const languageTitle = scope === "pilot" && !has(languageKey) ? language[locale].title : copy(languageKey);
  const globe = button("", { "data-act": "language", "aria-haspopup": "dialog", "aria-label": languageTitle }, illustration("globe"));
  const saver = pictureButton("ui/buttons/saver", "battery", { "data-act": "saver", "aria-pressed": "false" });
  const records = ([["chart", "chart"], ["log", "log"], ["hold", "sail"]] as const)
    .filter(([name]) => has(`ui/buttons/${name}`))
    .map(([name, icon]) => pictureButton(`ui/buttons/${name}`, icon, { "data-open": name, "aria-pressed": "false" }));
  const recordsName = has("ui/buttons/records") ? copy("ui/buttons/records") : false;
  function scene(id: string, kind: string, children: Child[], options: SceneOptions = {}): Element {
    const { hud, tabs, sides, extra = [], backdrop = kind === "port" || kind === "sea" || kind === "fight" || kind === "last" } = options;
    const layout = kind === "chart" ? "panel" : kind === "fight" ? "fight" : false;
    const tools = el("div", "picture-tools", {},
      el("div", "picture-actions", {},
        el("div", "open controls", {}, globe, el("div", "power", { hidden: layout !== false }, saver)),
        el("nav", "open", { hidden: layout !== false || records.length === 0, "aria-label": recordsName }, ...records)),
      el("p", "toast", { role: "status" }));
    return el("div", "stage", { id, "data-preview-scene": id, "data-language-layout": layout, hidden: true }, tools,
      el("section", "scene", { "data-scene": kind },
        ...(backdrop ? [el("canvas", "", { "data-preview-canvas": "", "aria-hidden": "true" })] : []),
        ...(hud ? [hud] : []), ...extra,
        el("div", "panel", {}, ...(sides ? [sides] : []), el("div", "body", {}, ...children)),
        ...(tabs ? [tabs] : [])));
  }
  function say(who: string, line: string, omen?: string): Element {
    return el("div", "say tight", {}, illustration("crew", 50, "face"), el("div", "", {},
      ...(omen === undefined ? [] : [el("p", "omen", {}, omen)]), el("b", "", {}, who), el("span", "", {}, line)));
  }
  function paragraph(key: string, cls = "", slots: Values = {}): Element {
    return el("p", cls, { "data-copy": key }, copy(key, slots));
  }
  function pill(value: string, full = value): Element {
    return el("output", "preview-pill", { "data-pill": "", "aria-label": full, title: full }, el("span", "", hideArt, value));
  }
  function hud(name: string, tag?: string, balance?: number): Element {
    return el("div", "hud", {}, el("b", "", { title: name }, name), ...(tag === undefined ? [] : [el("em", "", {}, tag)]),
      ...(balance === undefined ? [] : [el("span", "", {}, illustration("coin"), ...(has("ui/tag/gold") ? [el("i", "sr", {}, `${copy("ui/tag/gold")} `)] : []), el("span", "", {}, money(balance)))]));
  }
  const bosun = copy("ui/port/bosun");
  const salt = copy("good/salt/name");
  const visited = copy(portKey("salt", true));
  const dim = copy(portKey("salt", false));
  const first = scene("first", "port", [
    ...["ui/openVoyage", "ui/openVoyageTab"].map((key) => button("act", labeled(key), short(key))),
    say(bosun, copy("lines/first")), paragraph("tips/depart", "lead"), say(bosun, copy("ports/salt/text")),
    say(copy("ports/salt/person/name"), copy("ports/salt/person/hello")),
  ], { hud: hud(visited, copy("ui/ship/first"), RULES.start.money), backdrop: true });

  function badge(n: number, hidden: boolean): Element {
    return el("span", "count", { hidden }, ...parts(pattern("ui/port/owned", { count: n })).map((part) =>
      typeof part === "string" ? el("i", "sr", {}, part) : el("span", "", {}, String(n))));
  }
  function trade(what: string, label: string, price: number | null, cls: string, expanded: Attrs, choices = false, visible = label): Element {
    const amount = price === null ? "" : money(price);
    const aria = price === null ? copy("ui/port/tradeLabel/unpriced", { what, label })
      : copy("ui/port/tradeLabel/priced", { what, label, price: amount });
    return button(cls, { "aria-label": aria, ...expanded }, el(choices ? "span" : "small", "", {}, visible), el(choices ? "small" : "span", "", {}, amount));
  }
  const pieces = (n: number) => copy("ui/port/pieces", { n });
  const marketName = (mode: "buy" | "sell") => copy(`ui/port/${mode}`);
  const game = newGame(2, CATALOG, []);
  const visit = "dark", jobPay = Math.round(GOODS.salt * 3 * RULES.job.fetchRate);
  // Eight spaces are occupied; the fifth piece has no quote.
  function marketView(stock: number, job: boolean): View {
    return makeView({ ...game, grade: 2, supply: stock, goods: { fish: 8 - stock }, arrivals: 2,
      jobs: job ? [{ id: "preview", text: "g-feast", kind: "fetch", from: "salt", to: "salt", foe: null, good: "salt", count: 3, cells: 0, pay: jobPay, gift: null }] : [],
      memo: { [visit]: { n: 1, sell: { salt: 15 } } } },
      { cat: CATALOG, blowing: true, codex: [], notices: [], problem: null, now: 0 });
  }
  const supply = copy("ui/port/supply");
  function saltRow(view: View): Element {
    const price = view.port!.goods.find(({ good }) => good === "salt")!;
    const totals = price.buyTotals, maximum = totals.length, have = view.goods.salt ?? 0;
    const need = jobNeed(view, "salt");
    const deal = dealOf(view, "salt");
    const quote = deal.k === "gain" ? deal : undefined;
    const port = quote === undefined ? "" : copy(portKey(quote.to, true));
    const profitable = quote === undefined ? undefined : worthCount(view, "salt", totals, quote.won);
    const gain = profitable?.all ?? 0;
    const gainKey = "ui/port/gainCount";
    return el("div", "item trade", { "data-good": "salt" },
      el("div", "pic", {}, badge(have, have === 0)),
      el("div", "mid", {}, el("div", "head", {}, el("span", "name", {}, salt)),
        ...(quote === undefined ? [] : [el("span", "deal up", {}, copy("ui/port/deal/gain", { port, won: money(quote.gain) }))]),
        ...(need > have ? [el("span", "need", {}, copy("ui/port/need/short", { n: need, have, missing: need - have }))] : [])),
      trade(salt, marketName("buy"), price.buy, "price buy", { "aria-expanded": "true" }, false, short("ui/port/buy")),
      trade(salt, marketName("sell"), price.sell, "price sell", { "aria-expanded": "false", disabled: price.sellTotals.length === 0 }, false, short("ui/port/sell")),
      el("div", "more", {},
        ...(quote === undefined || !has("ui/port/seenAt/last") ? [] : [paragraph("ui/port/seenAt/last", "dim", { port, won: money(quote.won) })]),
        ...(profitable?.jobs === 0 && gain > 0 && gain < maximum ? [paragraph("ui/port/warnSome/at", "dim warn", { port, n: gain })] : []),
        el("div", "counts", { "data-mode": "buy" },
          trade(salt, pieces(1), totals[0], "price", { "data-count": "1" }, true),
          trade(salt, pieces(5), null, "price", { "data-count": "5", disabled: true }, true),
          ...(gain > 1 && gain < maximum && has(gainKey)
            ? [trade(salt, copy(gainKey, { n: gain }), totals[gain - 1], "price", { "data-count": "gain" }, true)] : []),
          trade(salt, copy("ui/port/all", { n: maximum }), totals[maximum - 1], "price", { "data-count": "max" }, true))));
  }
  let tabs: Element | undefined;
  if (scope === "all") {
    tabs = el("nav", "tabs", { "aria-label": copy("ui/port/tabsName") },
      ...(["market", "pub", "pier", "yard", "depart"] as const).map((id) => {
        const key = `ui/port/tabs/${id}`;
        return button("", { "data-tab": id, "aria-pressed": String(id === "market"), ...labeled(key) }, illustration(id), short(key));
      }));
  }
  function supplyRow(view: View): Element {
    return el("div", "item trade", { "data-row": "supply" }, el("div", "pic", {}, illustration("keg", 30), badge(view.supply, false)),
      el("div", "mid", {}, el("span", "name", {}, supply), ...(has("ui/port/supplyNote") ? [el("span", "dim", {}, copy("ui/port/supplyNote"))] : [])),
      ...[1, 5].map((n) => trade(supply, pieces(n), RULES.supplyPrice * n, "price buy",
        { "data-act": "supply", disabled: n > view.cells.max - view.cells.used || RULES.supplyPrice * n > view.money })));
  }
  const stocked = marketView(RULES.start.supply, true), empty = marketView(0, false);
  const market = scene("market", "port", [saltRow(stocked), supplyRow(stocked),
    paragraph("ui/port/quantity", "dim", { good: salt, count: 3 }), paragraph("ui/port/tailwind/immediate", "dim"),
    paragraph("ui/port/tailwind/minutes", "dim", { n: 1 }),
  ], { hud: hud(visited, undefined, RULES.start.money), tabs, backdrop: true });
  const warning = scene("market-warning", "port", [saltRow(empty), supplyRow(empty), paragraph("ui/credit", "gain", { won: money(0) })]);
  const give = copy("ui/jobs/give", { good: salt, n: 3 });
  const job = scene("job", "port", [
    el("div", "item job", {}, button("fold", {}, copy("ui/jobs/reward", { brief: give, won: money(jobPay) })),
      el("div", "job-body", {}, paragraph("jobs/g-feast/ask"), button("act", {}, give))),
    el("div", "item", {}, ...([[1, 0], [3, 1]] as const).map(([n, have]) => paragraph("ui/port/need/short", "need", { n, have, missing: n - have }))),
    el("div", "item paid", {}, paragraph("jobs/g-feast/thanks")),
    ...(scope === "all" ? [
      el("div", "item paid", {}, paragraph("ui/port/giftGot/money", "gain", { won: money(0) })),
      el("div", "item paid", {}, paragraph("ui/port/giftGot/none", "dim")),
    ] : []),
  ]);

  function chartPort(id: string, known: boolean, x: number, y: number): Element {
    const key = portKey(id, known);
    return button("", { "data-port": id, ...labeled(key), "aria-pressed": String(known), style: `left:${x}%;top:${y}%` }, short(key));
  }
  const destinationKey = "ui/chart/exit/fog";
  const destination = copy(destinationKey), shownDestination = short(destinationKey);
  function exit(id: string, twin: boolean, x: number): Element {
    const key = portKey(id, true), fullFrom = copy("ui/chart/exitFrom", { port: copy(key) });
    const shownFrom = copy("ui/chart/exitFrom", { port: short(key) });
    return button("exit", { "data-exit": twin ? "pair" : "single", "aria-label": copy("ui/chart/exitLabel", { from: fullFrom, destination }), style: `left:${x}%;width:${twin ? 50 : 100}%` },
      ...(twin ? parts(pattern("ui/chart/exitLabel")).map((part) => typeof part === "string" ? part : part.slot === "from"
        ? el("small", "from", {}, shownFrom) : shownDestination) : [shownDestination]));
  }
  const chart = scene("chart", "chart", [
    el("div", "chart exits", {}, chartPort("salt", true, 25, 25), chartPort("dark", false, 75, 25),
      chartPort("cloud", true, 31, 58), chartPort("dawnstep", false, 70, 63), exit("salt", true, 25), exit("cloud", true, 75)),
    el("div", "chart exits", {}, chartPort("dark", true, 25, 25), chartPort("cloud", false, 75, 25),
      chartPort("dawnstep", true, 50, 65), exit("dark", false, 50)),
  ]);
  const nap = copy("discoveries/nap/name");
  const cellDetail = has("ui/isles/isle") ? copy("ui/isles/isle", { name: nap }) : nap;
  function explorationMap(off: boolean): Element {
    const map = off ? "offmap" : "isles", mapKey = `ui/${map}/map`, emptyKey = off ? "ui/offmap/blank" : "ui/isles/bare";
    const cells = Array.from({ length: 48 }, (_, i) => {
      const x = i % 8, y = Math.floor(i / 8), picked = off ? i === 47 : i === 10;
      const detail = !off && picked ? cellDetail : has(emptyKey) ? copy(emptyKey) : "";
      const label = detail === "" ? `${x + 1}, ${y + 1}` : copy("ui/isles/cellLabel", { x: x + 1, y: y + 1, detail });
      return button("", { "data-cell": `${x},${y}`, "aria-pressed": String(picked), "aria-label": label });
    });
    const marks = (vertical: boolean, count: number) => Array.from({ length: count }, (_, i) => {
      const n = String(i + 1);
      return el("line", "", {
        x1: vertical ? n : "0", x2: vertical ? n : "8", y1: vertical ? "0" : n, y2: vertical ? "6" : n,
        stroke: off ? "#98865e" : "#56a897", "vector-effect": "non-scaling-stroke",
      });
    });
    return el("div", "isles", { [`data-${map}`]: "" },
      ...(has("ui/language/scrollMap") ? [paragraph("ui/language/scrollMap", "dim map-scroll-note")] : []),
      el("div", "map-scroll", { tabindex: "0", ...(has(mapKey) ? { role: "group", "aria-label": copy(mapKey) } : {}) },
        el("div", off ? "chart grid off" : "chart grid", {},
          el("svg", "", { viewBox: "0 0 8 6", preserveAspectRatio: "none", ...hideArt },
            el("rect", "", { width: "8", height: "6", fill: off ? "#b8a67c" : "#115f5b" }),
            ...marks(true, 7), ...marks(false, 5)), ...cells)),
      ...(!off ? [el("div", "picked", {}, el("h3", "", {}, nap), paragraph("discoveries/nap/tale"))]
        : has("ui/offmap/ends") ? [el("div", "", {}, el("h3", "", {}, copy("ui/offmap/ends")), el("p", "", { "data-end": "1" }, longName))] : []));
  }
  const exploration = scene("exploration", "chart", [
    explorationMap(false), explorationMap(true),
    ...["x-land/choices/2/outcomes/3", "o-land/choices/0/outcomes/0"].map((result) =>
      el("div", "", { "data-result": result }, say(bosun, copy(`events/${result}/text`)))),
    say(bosun, copy("lines/blow/0")), say(bosun, copy("lines/calm/0")),
  ]);
  function hostLabel(key: string, slots?: Values): string {
    return copy(`ui/label/${key}`, slots);
  }
  const unvisited = scene("unvisited", "sea", [
    el("p", "", { "data-sidebar": "arrived" }, hostLabel("offPort", { port: dim })),
    el("p", "", { "data-sidebar": "sailing" }, hostLabel("sailing", { port: dim, minutes: 2 })),
    pill(hostLabel("arrived", { port: hostLabel("somePort") })),
  ]);
  const summary = scene("summary", "port", [
    el("p", "", { "data-sidebar": "docked" }, hostLabel("docked", { port: visited })),
    el("p", "", { "data-sidebar": "arrived" }, hostLabel("offPort", { port: visited })),
    pill(hostLabel("arrived", { port: visited })), pill(hostLabel("fighting")),
  ]);

  function event(id: string): Child[] {
    const base = `events/${id}`, content = CATALOG.events.find((e) => e.id === id)!;
    const key = `${base}/pill`;
    const order = content.choices.map((choice, i) => ({ i, choice })).sort((a, b) => Number(!!a.choice.pass) - Number(!!b.choice.pass));
    const picks = order.map(({ i, choice }) => {
      const notes: Child[] = [];
      if (choice.cost.ms) notes.push(el("span", "", {}, copy("ui/tag/longer", { minutes: RULES.event.ms[choice.cost.ms] / 60_000 })));
      if (choice.outcomes.some((o) => o.find && o.chance >= 0.6)) notes.push(el("span", "gain", {}, copy("ui/tag/odds/findHigh")));
      return button(`act pick${notes.length === 0 ? " quiet" : ""}`, { "data-choice": String(i) }, el("span", "", {}, copy(`${base}/choices/${i}/label`)),
        ...(notes.length === 0 ? [] : [el("small", "", {}, ...notes.flatMap((note, n) => n === 0 ? [note] : [el("i", "sr", {}, " · "), note]))]));
    });
    return [el("div", "", { "data-event": id }, pill(short(key), copy(key)), say(bosun, copy(`${base}/text`)), el("div", "acts", {}, ...picks)),
      ...content.choices.flatMap(({ outcomes }, i) => outcomes.map((_, j) =>
        el("div", "", { "data-result": `${id}/${i}/${j}` }, say(bosun, copy(`${base}/choices/${i}/outcomes/${j}/text`)))))];
  }
  const smoke = scene("event", "sea", event("h-smoke"), { backdrop: true });

  function damageLabel(side: keyof typeof icons, n: number, repair: boolean): string {
    return copy(`ui/fight/${repair ? "repair" : "damage"}`, { side: copy(`ui/fight/side/${side}`), n });
  }
  function mark(side: keyof typeof icons, n: number, repair = false): Element {
    return el("span", "mark", {}, illustration(icons[side], 10),
      el("i", "sr", {}, damageLabel(side, n, repair)), el("span", "", hideArt, copy(`ui/fight/${repair ? "gain" : "loss"}`, { n })));
  }
  const foe = copy("foes/redfox/name"), slip = copy("ui/fight/move/slip"), mate = copy("crew/gull/name");
  const skill = copy("ui/fight/skill", { name: mate, move: slip });
  const ourShip = has("ui/fight/us") ? copy("ui/fight/us") : copy("ui/ship/first");
  const aboard = { ...game, hull: 7, grade: 2, crew: [{ id: "gull" as const, aboard: true, mood: RULES.crew.start, sailed: 0, tale: 0 }] };
  const fightState = startFight(aboard, "redfox", 0, () => 0.4);
  const feintState = startFight(aboard, "redfox", 0, () => 0);
  const partsOfShip = Object.keys(icons) as (keyof typeof icons)[];
  function side(state: Fight, id: "me" | "them", title: string): Element {
    return el("div", "side", { "data-side": id }, el("b", "", { title }, title),
      ...partsOfShip.filter((part) => has(`ui/fight/side/${part}`)).map((part) =>
        el("span", "", {}, illustration(icons[part]), el("small", "", {}, `${copy(`ui/fight/side/${part}`)} `),
          el("strong", "", {}, String(state[id][part])), el("em", "down"))));
  }
  const theirSide = has("ui/fight/foe") ? copy("ui/fight/foe") : foe;
  const ourSide = has("ui/fight/we") ? copy("ui/fight/we") : ourShip;
  function fightMove(state: Fight, id: Move, available: readonly Move[]): Element {
    const key = `ui/fight/move/${id}`, disabled = !available.includes(id);
    const predicted = guess(state, id, aboard);
    const notes: Child[] = [], spokenNotes: string[] = [];
    function plain(noteKey: string): void {
      const value = copy(noteKey);
      notes.push(el("span", "", {}, value));
      spokenNotes.push(value);
    }
    if (disabled) plain("ui/fight/why/near");
    if (id === "close") plain("ui/fight/nearer");
    if (id === "open") plain("ui/fight/farther");
    if (id === "dodge" && partsOfShip.every((part) => predicted.me[part] === 0)) plain("ui/fight/safe");
    const groups = [[undefined, predicted.mend], [theirSide, predicted.them], [ourSide, predicted.me]] as const;
    for (const [who, amounts] of groups) {
      if (amounts === undefined) continue;
      const stats = partsOfShip.filter((part) => (amounts[part] ?? 0) > 0);
      if (stats.length === 0) continue;
      const repair = who === undefined, nodes = stats.map((part) => mark(part, amounts[part]!, repair));
      const tail = repair ? copy("ui/fight/mends", { n: state.mends }) : "";
      notes.push(el("span", "", repair ? { "data-preview-repair": "" } : {}, ...(who === undefined ? [] : [`${who} `]),
        ...nodes, ...(tail === "" ? [] : [` ${tail}`])));
      spokenNotes.push(who ?? "", ...stats.map((part) => damageLabel(part, amounts[part]!, repair)), tail);
    }
    return button("act", { "data-move": id, disabled, "aria-label": [copy(key), ...spokenNotes.filter(Boolean)].join(" ") },
      el("span", "", {}, short(key)), el("small", "", {}, ...notes));
  }
  function battle(id: string, state: Fight): Element {
    const available = canMove(state);
    const moves = (scope === "all" ? MOVES : ["iron"] as const).map((move) => fightMove(state, move, available));
    if (scope === "all") {
      const mateNote = copy(state.aids.length > 0 ? "ui/fight/mateBare" : "ui/fight/mateNote");
      moves.push(button("act quiet", { "data-act": "mate", "aria-label": `${copy("ui/fight/mate")} ${mateNote}` },
        el("span", "", {}, short("ui/fight/mate")), el("small", "", {}, mateNote)));
    }
    const telling = `foes/redfox/tell/${state.shown}`;
    const omen = has("ui/fight/next") ? copy("ui/fight/next", { move: copy(`ui/fight/foeMove/${state.shown}`) }) : undefined;
    const slipPrediction = available.includes("slip") && scope === "all" ? guess(state, "slip", aboard) : undefined;
    const slipNotes = slipPrediction === undefined ? [] : partsOfShip.flatMap((part) =>
      slipPrediction.me[part] > 0 ? [mark(part, slipPrediction.me[part])] : []);
    const aid = available.includes("slip") ? el("div", "aids", { role: "group", ...(has("ui/fight/aids") ? labeled("ui/fight/aids") : {}) },
      el("div", "faces", {}, button("face", { "data-aid": "slip", "aria-expanded": "true",
        "aria-label": copy("ui/fight/skillLabel", { name: mate, move: slip }) }, illustration("crew", 30))),
      el("div", "aid", {}, el("div", "mid", {}, el("b", "", {}, skill),
        ...(slipPrediction === undefined ? [] : [el("span", "", {}, copy("skill/slip")), el("small", "", {},
          el("span", "", {}, ...(slipNotes.length === 0 ? [copy("ui/fight/safe")] : slipNotes)))])),
      ...(scope === "all" ? [button("act", { "data-act": "aid" }, copy("ui/fight/use"))] : []))) : undefined;
    return scene(id, "fight", [
      ...(has(telling) ? [say(bosun, state.shown === "brace" ? `${copy(telling)} ${copy("foes/redfox/hint")}` : copy(telling), omen)] : []),
      el("div", "acts", {}, el("div", "moves", {}, ...moves)),
      ...(scope === "pilot" && id === "fight" ? [
        el("p", "dim", { "data-preview-repair": "" }, mark("hull", guess(state, "mend", aboard).mend!.hull, true)),
      ] : []),
    ], { hud: hud(foe, copy("ui/fight/turn", { n: state.turn + 1, max: RULES.fight.turns })),
      sides: el("div", "sides", {}, side(state, "me", ourShip), side(state, "them", foe)), extra: aid === undefined ? [] : [aid] });
  }
  const fight = battle("fight", fightState), feint = battle("fight-feint", feintState);
  const fleet = scene("fleet", "last", event("last-fleet"), { backdrop: true });

  const tale = scene("tales", "port", [
    ...["star", "gull", "scope", "boom", "ladle", "needle", "coin", "ledger"].map((id) => {
      const key = `crew/${id}`;
      return say(copy(`${key}/name`), copy(`${key}/hello`));
    }),
    ...["star", "gull", "ledger"].map((id) => {
      const key = `tales/${id}/0`;
      return el("div", "item guest tale", { "data-tale": id }, el("div", "bust", {}, illustration("crew", 40)),
        el("div", "mid", {}, el("div", "head", {}, el("b", "", {}, copy(`crew/${id}/name`))), el("h3", "", {}, copy(`${key}/title`)),
          paragraph(`${key}/said/0`, "said"), paragraph(`${key}/said/1`, "said")));
    }),
    ...[TRIPS.supply[1], TRIPS.supply[2]].map((supplies) => paragraph("trip/supply", "dim", { supplies })),
    ...[TRIPS.bounty[1], TRIPS.bounty[2]].map((factor) => paragraph("trip/bounty", "dim", { percent: Math.round((factor - 1) * 100) })),
  ]);

  function namingBox(id: string, kept: string[], label?: string): Element {
    return el("div", `naming${id === "captain" ? "" : " place"}`, { "data-place": id },
      ...(label === undefined ? [] : [el("h3", "", {}, label)]),
      el("div", "names", { role: "group", ...(label === undefined ? {} : { "aria-label": label }) },
        ...kept.map((word) => button("act quiet", {}, word))));
  }
  const captainNames = selected.filter(({ key }) => /^names\/\d+$/.test(key)).map(({ key }) => copy(key).trim().normalize("NFC"));
  const naming = scene("naming", "port", [
    namingBox("captain", captainNames.slice(0, 3), has("ui/dream/name") ? copy("ui/dream/name") : undefined),
    ...Array.from(names, ([id, words]) => namingBox(id, words.slice(0, 3), has("ui/naming/ask") ? copy("ui/naming/ask") : undefined)),
    ...(scope === "all" ? [
      namingBox("long", [longName]),
      el("div", "naming place", { "data-exhausted-name": "rapids" },
        el("div", "names", {}, button("act quiet", {}, exhaustedName(locale, values, exceptions, "rapids", new Set(names.get("rapids")))))),
      el("p", "", { "data-entered-name": "" }, enteredName),
    ] : []),
  ], { backdrop: true, hud: hud(scope === "all" ? longName : captainNames[0]) });
  const ending = scene("ending", "last", [
    el("h2", "", {}, copy("dream/chart/name")), ...event("last-chart"),
    ...Array.from(names).filter(([id]) => id.startsWith("last/")).map(([id, words]) => namingBox(id, words.slice(0, 3))),
    say(bosun, copy("lines/namedLast")), paragraph("dream/chart/done"),
  ], { backdrop: true });

  const days = (elapsed: number) => elapsed <= 1 ? copy("story/days/one") : copy("story/days/many", { days: elapsed });
  function storyValues(row: BriefRow, index: number): Values {
    const island = names.get(`last/${index - 9}`)?.[0] ?? longName;
    const crew = (id: string) => copy(`crew/${id}/name`);
    const text: Record<string, string> = { port: visited, ship: has("ship/swift/name") ? copy("ship/swift/name") : copy("ui/ship/first"),
      dyePort: visited, closestCrew: crew("scope"), firstCrew: crew("scope"), secondCrew: crew("star"), teller: crew("star"),
      firstFound: nap, lastFound: nap, firstName: longName, lastName: longName, grownPort: visited, island, heir: crew("scope") };
    return Object.fromEntries(Object.entries(row.slots).map(([key, slot]) => {
      if (key === "elapsed" && typeof slot.example === "number") return [key, locale === "ko" ? slot.example : days(slot.example)];
      if (key === "gold" && typeof slot.example === "number") return [key, locale === "ko" ? slot.example : slot.example.toLocaleString(locale)];
      return [key, typeof slot.example === "number" ? slot.example : text[key]];
    }));
  }
  const story = scene("story", "retire", [
    el("div", "tale", {}, el("div", "", {}, ...selected.flatMap((row) => {
      const match = /^story\/(\d+)\/(\d+)$/.exec(row.key);
      if (!match) return [];
      const chapter = Number(match[1]), index = Number(match[2]), slots = storyValues(row, index);
      const line = storyKo.lines[chapter][index];
      const elapsed = row.slots.elapsed?.example;
      return [el("p", "", { "data-copy": row.key }, locale === "ko" ? renderStoryKo({ ...line, ko: row.ko }, slots)
        : copy(row.key, slots, typeof elapsed === "number" ? { elapsed } : undefined))];
    }))), el("p", "dim", {}, days(1)), el("p", "dim", {}, days(2)),
    ...selected.filter(({ key }) => key.startsWith("story/unknown/")).map(({ key }) => paragraph(key, "dim")),
  ]);

  const notices = el("div", "stage", { id: "notices", "data-preview-scene": "notices", hidden: true },
    ...([["paseo", "asking", "more", 1, "ui/buttons/goto", enterTitle],
      ["paseo", "waiting", "only", 0, "ui/buttons/goto", enterTitle],
      ["paseo", "done", "more", 2, "ui/buttons/goto", enterTitle],
      ["orca", "waiting", "only", 0, null, copy("ui/notice/anonymous", { id: "123456" })],
      ["orca", "done", "more", 2, "ui/notice/confirm", copy("ui/notice/anonymous", { id: "123456" })]] as const)
      .map(([host, state, branch, count, go, title]) => {
        const text = copy(`ui/notice/${state}/${branch}`, { title, count });
        return el("footer", "notice", { "data-host": host, "data-notice": state, role: "status" },
          el("span", "", { title: text }, text), ...(go === null ? [] : [button("", labeled(go), short(go))]));
      }));
  const recovery = scene("recovery", "port", [paragraph("ui/problem/newer", "problem"), paragraph("ui/problem/offline", "problem"),
    button("act", labeled("ui/buttons/reopen"), short("ui/buttons/reopen"))]);

  const scenes = [first, market, warning, job, chart, exploration, unvisited, summary, smoke, fleet, fight, feint, tale, naming, ending, story, notices, recovery];
  if (scope === "all") {
    scenes.push(scene("short-titles", "chart", CATALOG.ports.map(({ id }) => {
      const real = portKey(id, true), masked = portKey(id, false);
      return el("div", "chart", { "data-summary-port": id },
        button("", { "data-known": "", ...labeled(real), style: "left:25%;top:35%" }, short(real)),
        button("", { "data-dim": "", ...labeled(masked), style: "left:75%;top:35%" }, short(masked)));
    }).concat(CATALOG.events.map(({ id }) => {
      const key = `events/${id}/pill`;
      return el("p", "", { "data-summary-event": id }, pill(short(key), copy(key)));
    }))));
  }
  const css = readFileSync("frame/style.css", "utf8");
  const { buildSync } = createRequire(resolve("package.json"))("esbuild") as typeof Esbuild;
  const screen = buildSync({
    stdin: { contents: 'export { fitWindow } from "./frame/draw/screen";', resolveDir: process.cwd() },
    bundle: true, format: "iife", globalName: "PreviewScreen", write: false,
  }).outputFiles[0].text;
  const document = JSON.stringify({ scenes, title: copy("ui/appName") }).replaceAll("<", "\\u003c");
  return `<!doctype html>
<html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title></title><style>${css}
#preview-tools { height: 44px; display: flex; justify-content: center; }
#scene-picker { min-height: 44px; font: inherit; }
#app { height: calc(100% - 44px); }
.preview-pill { display: inline-block; padding: 2px 6px; background: var(--name); color: var(--onInk); }
</style></head><body>
<div id="preview-tools"><select id="scene-picker" aria-label="QA"></select></div><main id="app"></main>
<script id="preview-data" type="application/json">${document}</script>
<script>
${screen}
const { scenes, title } = JSON.parse(document.getElementById('preview-data').textContent);
const app = document.getElementById('app');
const picker = document.getElementById('scene-picker');
const svg = 'http://www.w3.org/2000/svg';
function node(value) {
  if (typeof value === 'string') return document.createTextNode(value);
  const [tag, cls, attrs, children] = value;
  const el = tag === 'svg' || tag === 'path' || tag === 'line' || tag === 'rect' ? document.createElementNS(svg, tag) : document.createElement(tag);
  if (cls) el.setAttribute('class', cls);
  for (const [key, data] of Object.entries(attrs)) if (data !== false) el.setAttribute(key, data === true ? '' : data);
  if (children.length === 1 && typeof children[0] === 'string') el.textContent = children[0];
  else for (const child of children) el.append(node(child));
  return el;
}
document.title = title;
const stages = new Map();
for (const scene of scenes) {
  const stage = node(scene);
  stages.set(stage.id, stage);
  app.append(stage);
  const option = document.createElement('option');
  option.value = stage.id;
  option.textContent = stage.id;
  picker.append(option);
}
function show(id) {
  if (!stages.has(id)) id = 'first';
  picker.value = id;
  for (const [key, stage] of stages) stage.hidden = key !== id;
}
function fit() {
  const fit = PreviewScreen.fitWindow();
  const pic = fit.wide?.pic ?? fit.app;
  app.dataset.wide = String(fit.wide !== null);
  app.style.setProperty('--w', fit.app + 'px');
  app.style.setProperty('--pic', pic + 'px');
  app.style.setProperty('--side', (fit.wide?.side ?? 0) + 'px');
  for (const map of app.querySelectorAll('.stage:not([hidden]) .chart:not(.grid)')) {
    if (map.clientWidth) map.classList.toggle('tall', map.clientWidth < 300);
  }
  const canvas = app.querySelector('.stage:not([hidden]) [data-preview-canvas]');
  if (canvas) {
    const scene = canvas.parentElement;
    const panel = scene.querySelector('.panel');
    const aids = scene.querySelector('.aids');
    const card = scene.querySelector('.aid');
    const sides = panel.querySelector('.sides');
    // Measure each viewport as if this static card had just opened.
    if (card && card.parentElement !== aids) aids.append(card);
    function sizeCanvas() {
      const height = fit.wide !== null ? scene.clientHeight : scene.dataset.scene === 'port' ? scene.clientHeight * 0.4
        : scene.clientHeight - panel.offsetHeight + 26;
      canvas.style.height = Math.max(100, height) + 'px';
    }
    canvas.style.width = pic + 'px';
    sizeCanvas();
    if (card && sides && card.getBoundingClientRect().bottom > sides.getBoundingClientRect().top) {
      panel.insertBefore(card, panel.querySelector('.body'));
      sizeCanvas();
    }
  }
}
picker.addEventListener('change', () => { window.location.hash = picker.value; show(picker.value); fit(); });
window.addEventListener('hashchange', () => { show(window.location.hash.slice(1)); fit(); });
window.addEventListener('resize', fit);
show(window.location.hash.slice(1));
fit();
</script></body></html>`;
}
