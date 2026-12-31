import type { PartId, PortId, ShipId, View } from "../../../shared/schema";
import { goalOf } from "../../../shared/game/hints";
import { PARTS, RULES, SHIPS } from "../../../shared/game/rules";
import type { Env } from "../../app";
import { icon } from "../../draw/icons";
import { rememberPicture } from "../../draw/screen";
import { frameOf, lookOf, shipOf, type Ship, type ShipLook } from "../../draw/ship";
import { actButton, goalLines, hullBar, make, syncRows, traitsOf } from "../bits";
import { type PortView, repairNote, repairPlan, type Tab } from "./tab";

/** 부품의 네 자리. */
const SLOTS = ["sail", "hold", "plate", "gun"] as const;
type Slot = (typeof SLOTS)[number];

/** 짧은 조각들을 가운뎃점으로 잇는다. 줄은 조각 사이에서만 바뀐다. */
function inBits(el: HTMLElement, bits: readonly string[]): void {
  if (el.textContent !== bits.join(" · ")) el.replaceChildren(...bits.flatMap((b, i) => [...(i > 0 ? [" · "] : []), make("span", "bit", b)]));
}

/** 펼친 칸에서 처음 보이는 줄. 안내 글은 숨을 수 있고, 보여도 그 아래 물건까지 보여야 하므로 줄(.item)을 먼저 찾는다. */
const firstShown = (host: HTMLElement): HTMLElement | undefined => {
  const shown = [...host.children].filter((c): c is HTMLElement => c instanceof HTMLElement && !c.hidden);
  return shown.find((c) => c.classList.contains("item")) ?? shown[0];
};

/** boughtBig: 이 정박에서 큰 배를 샀나. */
export function yardTab(env: Env, boughtBig: (v: View) => boolean): Tab {
  let lastV: View | null = null;
  let lastOnline = true, revision = -1;
  /** 펼친 자리. null이면 모두 접힌 것. */
  let openSlot: Slot | "ship" | "dye" | null = null;
  /** 펼친 자리를 정한 항구와 도착 번호. 바뀔 때만 새로 정한다. */
  let slotKey = "";

  /** 사기 전에 보는 모습. 바다와 부두에 나오는 바로 그 배다. rows는 보여 줄 줄의 처음과 끝. */
  function preview() {
    const box = make("div", "look"), canvas = make("canvas");
    canvas.setAttribute("aria-hidden", "true");
    box.append(canvas);
    box.hidden = true;
    /** 지금 그려 둔 배. 새 배의 그림은 늦게 오고 그동안 두돛배로 대신하므로, 바라는 모습이 아니라 그린 배를 기억한다. */
    let shown: Ship | null = null, wanted: ShipLook | null = null;
    let from = 0, to = 0;
    function paint(ship: Ship | null): boolean {
      const g = ship && canvas.getContext("2d");
      if (ship === null || g === null || g.isContextLost?.()) {
        shown = null;
        box.hidden = true;
        return false;
      }
      shown = ship;
      canvas.width = ship.frame.w; canvas.height = to - from;
      g.drawImage(ship.whole, 0, -from);
      box.hidden = false;
      return true;
    }
    // 복구를 기다리는 사이 승급 칸이 숨거나, 크기가 다른 원본 그림이 도착할 수 있다.
    const restore = () => wanted === null || paint(shipOf(env.art, wanted));
    return {
      el: box,
      hide() { wanted = shown = null; box.hidden = true; },
      show(look: ShipLook, rows: [number, number]) {
        wanted = { ...look, hull: RULES.hullMax };
        const ship = shipOf(env.art, wanted);
        if (ship !== null && ship === shown && from === rows[0] && to === rows[1]) return;
        [from, to] = rows;
        rememberPicture(canvas, restore, paint(ship));
      },
    };
  }
  /** 이름과 값이 함께 있는 단추. */
  function costButton(btn: HTMLButtonElement): { btn: HTMLButtonElement; label: HTMLElement; cost: HTMLElement } {
    const label = make("span"), cost = make("small");
    btn.className = "act";
    btn.append(label, cost);
    return { btn, label, cost };
  }

  // ── 선체와 수리 ──
  const hullRow = make("div", "item hull");
  const bar = hullBar(), hullN = make("span");
  const repair = costButton(actButton("repair", () => env.act({ type: "repair" })));
  const fixNote = make("span", "dim"), hullName = make("i", "sr");
  hullRow.append(icon("heart"), hullName, hullN, bar.el, repair.btn, fixNote);

  // ── 큰 배: 다음 목표 ──
  const goal = make("div", "item part goal");
  goal.dataset.goal = "";
  // 가장 큰 배는 안개 항구부터 판다. 등급 2에게 그 배가 무엇을 여는지 말한다.
  const farShip = make("p", "lead");
  const goalLook = preview(), goalLeft = make("p", "dim"), goals = goalLines(env);
  const upgrade = costButton(actButton("upgrade", () => env.act({ type: "upgrade" })));
  const goalText = make("div", "mid");
  goalText.append(goalLeft);
  // 큰 배를 산 그 정박 동안에만, 새로 열린 해역을 바로 보러 갈 수 있게 한다.
  const openChart = actButton("openChart", () => env.open("chart", lastV === null || lastV.grade < 3 ? "fog" : lastV.grade === 3 ? "far" : "off"));
  openChart.className = "act";
  goal.append(goals.el, farShip, goalLook.el, goalText, upgrade.btn);

  // ── 부품: 자리마다 접는 단추와, 그 바로 아래 부품 줄을 담는 칸 ──
  // 단추는 한 번 만들고 계속 쓴다(초점이 남아야 한다).
  const fogYard = make("p", "lead");
  fogYard.hidden = true;
  type SlotRow = { btn: HTMLButtonElement; name: HTMLElement; hints: HTMLElement; mark: HTMLElement; host: HTMLElement };
  const slotRows = new Map<Slot, SlotRow>();
  for (const slot of SLOTS) {
    const btn = make("button", "act quiet");
    btn.dataset.slot = slot;
    const name = make("span"), hints = make("span", "hints"), mid = make("span", "mid"), mark = make("small");
    mid.append(name, hints);
    btn.append(mid, mark);
    btn.addEventListener("click", () => {
      openSlot = openSlot === slot ? null : slot; // 펼친 자리를 누르면 모두 접힌다
      if (lastV !== null && lastV.port !== null) update(lastV, lastV.port, lastOnline);
      // 맨 아래 자리면 펼친 것이 화면 밖에 숨는다. 첫 칸을 보인 뒤, 누른 줄(초점)도 보이게 한 번 더 맞춘다.
      if (openSlot === slot) { firstShown(host)?.scrollIntoView({ block: "nearest" }); btn.scrollIntoView({ block: "nearest" }); }
    });
    const host = make("div");
    host.hidden = true;
    slotRows.set(slot, { btn, name, hints, mark, host });
  }
  const grown = make("p", "dim");

  /** 부품 자리와 같은, 접는 단추 하나와 그 아래 칸. */
  function foldOf(id: "ship" | "dye") {
    const btn = make("button", "act quiet"), hints = make("span", "hints"), mark = make("small"), title = make("span"), mid = make("span", "mid"), host = make("div");
    btn.dataset.slot = id;
    mid.append(title, hints);
    btn.append(mid, mark);
    btn.addEventListener("click", () => {
      openSlot = openSlot === id ? null : id;
      if (lastV !== null && lastV.port !== null) update(lastV, lastV.port, lastOnline);
      if (openSlot === id) { firstShown(host)?.scrollIntoView({ block: "nearest" }); btn.scrollIntoView({ block: "nearest" }); }
    });
    return { btn, hints, title, host, show(shown: boolean, online: boolean): boolean {
      const open = shown && openSlot === id;
      btn.hidden = !shown;
      btn.disabled = !online;
      const P = env.copy.T.port;
      mark.textContent = open ? P.fold : P.unfold;
      btn.setAttribute("aria-expanded", String(open));
      host.hidden = !open;
      return open;
    } };
  }

  // ── 배의 종류: 안개 항구와 먼 항구에서만 ──
  const kinds = foldOf("ship");
  const kindLead = make("p", "lead");
  function makeShip(id: ShipId) {
    const row = make("div", "item part"), look = preview(), text = make("div", "mid"), note = make("span", "dim");
    row.dataset.kind = id;
    const buy = costButton(actButton("buyShip", () => env.act({ type: "buyShip", ship: id })));
    const name = make("b", "name"), sr = make("i", "sr"), traitSlot = make("div"), line = make("p", "dim line");
    buy.btn.prepend(sr);
    text.append(name, traitSlot, note);
    row.append(look.el, text, line, buy.btn);
    return { el: row, look, buy, note, name, sr, traitSlot, line, revision: -1 };
  }
  const shipRows = new Map<ShipId, ReturnType<typeof makeShip>>();

  // ── 돛 물감: 큰 배부터. 항구마다 그곳의 것 하나를 팔고, 산 것은 어디서나 다시 칠한다 ──
  const dyes = foldOf("dye"), dyeLead = make("p", "lead");
  function makeDye(id: PortId | null) {
    const row = make("div", "item part"), look = preview(), text = make("div", "mid"), note = make("span", "dim");
    row.dataset.dye = id ?? "";
    const btn = costButton(actButton("dye", () => {
      if (lastV !== null) env.act(id === null || lastV.dyes.owned.includes(id) ? { type: "wearDye", dye: id } : { type: "buyDye" });
    }));
    const name = make("b", "name"), sr = make("i", "sr"), line = make("p", "dim line");
    btn.btn.prepend(sr);
    text.append(name, note);
    row.append(look.el, text, line, btn.btn);
    return { el: row, look, btn, note, name, sr, line, revision: -1 };
  }
  const dyeRows = new Map<PortId | null, ReturnType<typeof makeDye>>();

  const el = make("div");
  el.append(hullRow, goal, fogYard, kindLead, kinds.btn, kinds.host);
  for (const slot of SLOTS) {
    const row = slotRows.get(slot)!;
    el.append(row.btn, row.host);
  }
  el.append(dyes.btn, dyes.host, grown);

  function makePart(id: PartId) {
    const row = make("div", "item part"), look = preview(), text = make("div", "mid");
    row.dataset.part = id;
    const name = make("b", "name"), sr = make("i", "sr"), traitSlot = make("div"), line = make("p", "dim line");
    const buy = costButton(actButton("part", () => {
      if (lastV !== null) env.act(lastV.parts.owned.includes(id) ? { type: "fitPart", part: id } : { type: "buyPart", part: id });
    }));
    buy.btn.prepend(sr);
    const note = make("span", "dim");
    text.append(name, traitSlot, buy.btn, note);
    row.append(look.el, text, line);
    return { el: row, look, buy, note, name, sr, traitSlot, line, revision: -1 };
  }
  const parts = new Map<PartId, ReturnType<typeof makePart>>();

  function update(v: View, port: PortView, online: boolean): void {
    const copy = env.copy, { T, LINES, SHIP_TEXT, DYE_TEXT, PART_TEXT } = copy, P = T.port;
    if (revision !== env.copyRevision) {
      revision = env.copyRevision;
      hullName.textContent = `${P.hullName} `;
      repair.label.textContent = P.repair;
      fogYard.textContent = LINES.fogYard;
      kinds.title.textContent = P.kinds;
      dyes.title.textContent = P.dye.title;
    }
    const held = document.activeElement === upgrade.btn;
    if (!boughtBig(v)) openChart.remove();
    else if (openChart.parentNode === null) { // 다시 붙이면 초점을 잃는다
      goal.append(openChart);
      if (held) openChart.focus({ preventScroll: true });
    }
    lastV = v;
    lastOnline = online;
    hullN.textContent = P.of(v.hull, RULES.hullMax);
    bar.update(v.hull);
    const fix = repairPlan(v);
    repair.cost.textContent = P.won(fix.cost);
    repair.btn.hidden = fix.k === "fixed"; // 성하면 단추 자리에 그 말을 적는다
    repair.btn.disabled = !online || fix.k === "poor";
    fixNote.textContent = repairNote(fix.k, copy);
    fixNote.hidden = fix.k === "ok";

    // 큰 배는 어디서나, 먼 바다에 갈 배는 안개 해역부터, 지도 밖에 갈 배는 먼 바다에서만 판다.
    const sea = v.ports.find((p) => p.id === port.id)?.region, away = sea !== "near", small = v.grade === 1 || (v.grade === 2 && away) || (v.grade === 3 && sea === "far");
    const price = v.grade === 1 ? RULES.grade2Price : v.grade === 2 ? RULES.grade3Price : RULES.grade4Price, left = price - v.money, shards = v.shards?.n ?? 0, torn = v.grade === 3 && shards < RULES.shards; // 조각이 모자라면 돈이 있어도 못 산다
    openChart.textContent = v.grade > 3 ? P.openOff : v.grade > 2 ? P.openFar : P.openChart;
    upgrade.label.textContent = v.grade === 1 ? P.upgrade : v.grade === 2 ? P.upgradeFar : P.upgradeOff;
    upgrade.cost.textContent = P.won(price);
    farShip.hidden = v.grade === 3 ? !small || torn : !(v.grade === 2 && away);
    farShip.textContent = v.grade === 3 ? LINES.offShip : LINES.farShip;
    goals.update(v);
    if (small) goalLook.show({ ...lookOf(v), grade: v.grade + 1 }, [0, frameOf({ grade: v.grade + 1, ship: v.ship }).keel + 2]);
    else goalLook.hide();
    upgrade.btn.hidden = !small;
    upgrade.btn.disabled = !online || left > 0 || torn;
    const next = goalOf(v);
    const dreamUpgrade = port.last === null && !small && next.k === "dream" && next.lack === "big";
    const elsewhere = port.last === null && !small && (dreamUpgrade || next.k === "big" || next.k === "ship4" || (next.k === "dream" && next.lack === "off"));
    goalLeft.textContent = [dreamUpgrade ? T.goal.bigNote : "", small && torn ? P.upgradeOffNeed(shards, RULES.shards) : "",
      (small || elsewhere) && left > 0 ? P.goalLeft(left) : "",
    ].filter(Boolean).join("\n");
    goalText.hidden = goalLeft.hidden = goalLeft.textContent === "";
    grown.hidden = v.grade === 1;
    grown.textContent = v.grade > 3 ? LINES.grade4 : v.grade > 2 ? LINES.grade3 : LINES.grade;

    const { cut, keel } = frameOf(v);
    /** 지금 못 하는 까닭. 사거나 단 뒤의 칸이 지금 쓴 칸보다 작으면 못 단다. */
    const reason = (id: PartId): string => {
      const { slot, price, cells: room } = PARTS[id];
      if (!v.parts.owned.includes(id) && v.money < price) return P.poor;
      return v.cells.used > v.cells.max - PARTS[v.parts[slot]].cells + room ? P.noFit : "";
    };
    const draw = (id: PartId): HTMLElement => {
      let row = parts.get(id);
      if (row === undefined) {
        row = makePart(id);
        parts.set(id, row);
      }
      const spec = PARTS[id], { slot, price } = spec, owned = v.parts.owned.includes(id), fitted = v.parts[slot] === id;
      if (row.revision !== revision) {
        row.revision = revision;
        const text = PART_TEXT[id];
        row.name.textContent = text.name;
        row.sr.textContent = `${text.name} `;
        row.line.textContent = text.line;
        row.traitSlot.replaceChildren(traitsOf(spec, copy));
      }
      // 포 그림 줄은 더 아래에, 판과 창고는 그대로, 돛은 돛대 위부터.
      const rows: [number, number] = slot === "sail" ? [0, cut + 12] : slot === "gun" ? [cut - 40, keel + 2] : [cut - 26, keel + 2];
      row.look.show({ ...lookOf(v), [slot]: id }, rows);
      const why = fitted ? "" : reason(id);
      row.buy.btn.hidden = fitted;
      row.buy.btn.disabled = !online || why !== "";
      row.buy.label.textContent = owned ? P.fit : P.buy;
      row.buy.cost.textContent = owned ? "" : P.won(price);
      row.buy.cost.hidden = owned;
      row.note.textContent = fitted ? P.fitted : why;
      row.note.hidden = row.note.textContent === "";
      return row.el;
    };

    // 항구나 도착 번호가 바뀔 때만 펼친 자리를 새로 정한다: 살 것(안 가진 것)이 있는 첫 자리, 다 샀으면 물감, 그것도 샀으면 돛.
    const key = `${port.id}|${v.arrivals}`;
    if (key !== slotKey) {
      slotKey = key;
      openSlot = SLOTS.find((slot) => port.yard.some((id) => PARTS[id].slot === slot && !v.parts.owned.includes(id))) ?? (port.dye !== null ? "dye" : "sail");
    }

    // ── 배 바꾸기 ──
    const shipsOpen = kinds.show(port.ships.length > 0, online);
    inBits(kinds.hints, [P.ours(SHIP_TEXT[v.ship].name), P.kindShop(port.ships.length)]);
    // 배를 한 번도 바꿔 보지 않았으면 갑판장이 알려 준다. 막 바꾼 정박에는 새 배 이야기를 한다.
    const swapped = v.log.findLast((e) => e.k === "ship");
    kindLead.hidden = !(port.ships.length > 0 && swapped === undefined) && !(swapped?.k === "ship" && swapped.n === v.arrivals);
    kindLead.textContent = swapped === undefined ? LINES.shipOpen : LINES.shipNew;
    syncRows(kinds.host, shipsOpen ? port.ships.map(({ id, cost }) => {
      let row = shipRows.get(id);
      if (row === undefined) shipRows.set(id, (row = makeShip(id)));
      if (row.revision !== revision) {
        row.revision = revision;
        const text = SHIP_TEXT[id];
        row.name.textContent = text.name;
        row.sr.textContent = `${text.name} `;
        row.line.textContent = text.line;
        row.traitSlot.replaceChildren(traitsOf(SHIPS[id], copy));
        row.buy.label.textContent = P.change;
      }
      row.look.show({ ...lookOf(v), ship: id }, [0, frameOf({ grade: v.grade, ship: id }).keel + 2]);
      const why = v.money < cost ? P.poor : v.cells.used > v.cells.max - SHIPS[v.ship].cells + SHIPS[id].cells ? P.noFit : "";
      row.buy.btn.disabled = !online || why !== "";
      row.buy.cost.textContent = P.won(cost);
      row.note.textContent = why;
      row.note.hidden = why === "";
      return row.el;
    }) : []);

    // ── 돛 물감 ──
    const dyesOpen = dyes.show(port.dye !== null || v.dyes.owned.length > 0, online);
    const nameOf = (id: PortId | null): string => (id === null ? undefined : DYE_TEXT[id]?.name) ?? P.dye.plain;
    inBits(dyes.hints, [P.dye.ours(nameOf(v.dyes.on)), ...(port.dye === null ? [] : [P.dye.shop(nameOf(port.id))])]);
    const dyed = v.log.findLast((e) => e.k === "dye");
    // 처음 보는 물감이면 무엇인지, 막 물들인 정박이면 그 이야기를 한다.
    dyeLead.textContent = v.dyes.owned.length === 0 ? LINES.dyeOpen : dyed?.n === v.arrivals && dyed.dye === v.dyes.on ? LINES.dyeNew : "";
    dyeLead.hidden = dyeLead.textContent === "";
    // 여기서 파는 것, 가진 것(최근에 산 것이 위), 맨 끝이 처음 돛.
    const jars: (PortId | null)[] = v.dyes.owned.length === 0 ? [] : [...v.dyes.owned].reverse();
    if (jars.length > 0) jars.push(null);
    if (port.dye !== null) jars.unshift(port.id);
    syncRows(dyes.host, dyesOpen ? [dyeLead, ...jars.map((id) => {
      let row = dyeRows.get(id);
      if (row === undefined) dyeRows.set(id, (row = makeDye(id)));
      if (row.revision !== revision) {
        row.revision = revision;
        const text = id === null ? undefined : DYE_TEXT[id], name = text?.name ?? P.dye.plain;
        row.name.textContent = name;
        row.sr.textContent = `${name} `;
        row.line.textContent = text?.line ?? "";
        row.line.hidden = text === undefined;
      }
      const on = v.dyes.on === id, buying = id !== null && !v.dyes.owned.includes(id), poor = buying && port.dye !== null && v.money < port.dye;
      row.look.show({ ...lookOf(v), dye: id }, [0, cut + 12]);
      row.btn.btn.hidden = on;
      row.btn.btn.disabled = !online || poor;
      row.btn.label.textContent = buying ? P.dye.buy : id === null ? P.dye.bare : P.dye.wear;
      row.btn.cost.textContent = buying && port.dye !== null ? P.won(port.dye) : "";
      row.btn.cost.hidden = !buying;
      row.note.textContent = on ? P.dye.on : poor ? P.poor : "";
      row.note.hidden = row.note.textContent === "";
      return row.el;
    })] : []);

    for (const slot of SLOTS) {
      const row = slotRows.get(slot)!;
      // 이 항구에서 파는데 안 가진 것, 그리고 가진 것.
      const shop = port.yard.filter((id) => PARTS[id].slot === slot && !v.parts.owned.includes(id));
      const owned = v.parts.owned.filter((id) => PARTS[id].slot === slot);
      // 선체 보강과 포: 여기서 팔거나, 처음 것 말고 가진 것이 있거나, 달린 것이 처음 것이 아니면 보인다.
      const shown = slot === "sail" || slot === "hold" || shop.length > 0 || owned.length >= 2 || v.parts[slot] !== `${slot}-plain`;
      row.btn.hidden = !shown;
      row.btn.disabled = !online;
      row.name.textContent = P.slot[slot];
      const fitted = P.fittedPart(PART_TEXT[v.parts[slot]].name);
      row.hints.textContent = shop.length === 0 ? fitted : `${fitted} · ${P.slotShop(shop.length)}`;
      row.mark.textContent = openSlot === slot ? P.fold : P.unfold;
      row.btn.setAttribute("aria-expanded", String(openSlot === slot));
      const open = openSlot === slot && shown;
      row.host.hidden = !open;
      // 지금 살 수 있는 것이 위로, 그다음 살 수 없는 것, 그다음 가진 것.
      syncRows(row.host, open ? [...shop.filter((id) => reason(id) === ""), ...shop.filter((id) => reason(id) !== ""), ...owned].map(draw) : []);
    }

    // 갑판장의 말: 안개 항구가 판과 포를 다 팔고 가진 판·포가 처음 것뿐이면 자리들 위에 한다. 다른 해역의 항구에도 판이나 포가 하나쯤 있을 수 있다.
    const sells = (s: Slot): boolean => port.yard.some((id) => PARTS[id].slot === s);
    const fogGear = v.ports.some((p) => p.id === port.id && p.region === "fog") && sells("plate") && sells("gun");
    const firstOnly = v.parts.owned.every((id) => {
      const s = PARTS[id].slot;
      return (s !== "plate" && s !== "gun") || id === "plate-plain" || id === "gun-plain";
    });
    fogYard.hidden = !(fogGear && firstOnly);
  }

  return { el, update };
}
