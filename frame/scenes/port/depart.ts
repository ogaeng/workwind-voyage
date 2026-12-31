import { jobNeed, lastSource } from "../../../shared/game/hints";
import { lastGoods, type Need } from "../../../shared/game/last";
import { needLine } from "../captain";
import type { GoodId, View } from "../../../shared/schema";
import { dueAt } from "../../../shared/game/jobstate";
import { CREW, PARTS, RULES } from "../../../shared/game/rules";
import { regionOpen } from "../../../shared/game/sea";
import type { Env } from "../../app";
import { actButton, make, portName, sayBox, supplyNote, supplyWarn, syncRows, tripTime } from "../bits";
import { hintLines } from "../jobs";
import { type PortView, repairNote, repairPlan, type Tab } from "./tab";

export function departTab(env: Env): Tab {
  const el = make("div");
  const bosun = sayBox(env);

  // ── 떠나기 전에: 보급품이 없거나 선체가 많이 상했을 때만 나온다 ──
  const prep = make("div");
  prep.dataset.prep = "";
  let supplyN = 0;
  function prepRow(act: "supply" | "repair", onClick: () => void) {
    const row = make("div", "item prep"), text = make("div", "mid"), head = make("div"), state = make("span", "dim"), note = make("span", "dim warn");
    text.append(head, state, note);
    const btn = actButton(act, onClick), label = make("small"), price = make("span");
    btn.className = "price buy";
    btn.append(label, price);
    row.append(text, btn);
    return { row, head, state, note, btn, label, price };
  }
  const supply = prepRow("supply", () => env.act({ type: "supply", count: supplyN }));
  const hull = prepRow("repair", () => env.act({ type: "repair" }));
  prep.append(supply.row, hull.row);

  const host = make("div");
  const tailNote = make("p", "dim");
  // 먼 바다의 항구에서는 숨은 섬을 찾으러도 떠난다. 어느 칸으로 갈지는 해도에서 고른다.
  const hunt = actButton("isles", () => env.open("chart", offPort ? "blank" : "isles")), huntName = make("span", "name"), huntTime = make("small"), huntRow = make("div", "item");
  let offPort = false; // 지도 밖의 항구에서는 빈칸을 채우러 떠난다
  hunt.className = "act";
  hunt.append(huntName, huntTime);
  huntRow.dataset.to = "";
  huntRow.append(hunt);
  // ── 마지막 항해: 두 걸음을 채운 뒤부터 맨 위에. 두 번 눌러 떠난다 ──
  const last = make("div", "item last"), lastHead = make("p", "who"), lastName = make("b"), needs = make("ul", "needs"), lastNotes = make("div"), lastTime = make("small");
  lastHead.append(lastName);
  let sure = false, lastSig = "", lastAdviceSig = "", lastCopyRevision = -1, revision = -1;
  const lastText = make("span", "name"), lastBtn = actButton("last", () => {
    if (!sure) { sure = true; lastText.textContent = env.copy.T.last.sure; return; }
    sure = false;
    env.act({ type: "last" });
  });
  lastBtn.className = "act";
  lastBtn.append(lastText, lastTime);
  last.dataset.last = "";
  last.append(lastHead, needs, lastNotes, lastBtn);
  el.append(last, bosun.el, prep, host, huntRow, tailNote);

  function advice(v: View, port: PortView, n: Need): { detail: string; local: string } {
    const copy = env.copy, { T, GOOD_TEXT, PART_TEXT, ROLE_TEXT } = copy, P = T.port;
    const missing = n.max - n.n, goods = lastGoods(n.k);
    if (goods.length > 0) {
      const count = T.last.missing(missing);
      const here = port.goods.find((g) => goods.includes(g.good) && g.buyTotals.length > 0)
        ?? port.goods.find((g) => goods.includes(g.good));
      if (here !== undefined) {
        const name = GOOD_TEXT[here.good].name;
        if (here.buyTotals.length === 0) {
          const reason = v.cells.used >= v.cells.max ? P.full : P.poor;
          const market = goods.length === 1 ? P.tabs.market : `${P.tabs.market} · ${name}`;
          return { detail: `${count} · ${market} · ${reason}`, local: "" };
        }
        const action = goods.length === 1 ? `${P.tabs.market} · ${P.buy}` : `${P.tabs.market} · ${P.buy} · ${name}`;
        return { detail: count, local: action };
      }
      let newest = -1, record = "";
      for (const good of goods) {
        const to = lastSource(v, good);
        if (to === null) continue;
        const at = v.ports.find((p) => p.id === to)?.memo?.n ?? -1;
        if (at <= newest) continue;
        newest = at;
        record = T.last.seenAt(GOOD_TEXT[good].name, portName(v, copy, to));
      }
      return { detail: record === "" ? count : `${count} · ${record}`, local: "" };
    }
    if (n.k === "money") return { detail: P.goalLeft(missing), local: "" };
    if (n.k === "port" || n.k === "offPort") {
      const region = n.k === "port" ? "far" : "off";
      if (regionOpen(v, region)) {
        const direct = v.ports.find((p) => p.known && p.region === region && port.departs.some((d) => d.to === p.id));
        if (direct !== undefined) return { detail: portName(v, copy, direct.id), local: "" };
        for (const { to: via } of port.departs) {
          const stop = v.ports.find((p) => p.id === via && p.known);
          if (stop === undefined || !regionOpen(v, stop.region)) continue;
          for (const [a, b] of v.routes) {
            const to = a === via ? b : b === via ? a : null;
            if (to === null || to === port.id) continue;
            const destination = v.ports.find((p) => p.id === to && p.known && p.region === region);
            if (destination !== undefined) return { detail: T.log.voyage(portName(v, copy, via), portName(v, copy, to)), local: "" };
          }
        }
      }
      return { detail: "", local: "" };
    }
    if (n.k === "supply") {
      const canBuy = v.money >= RULES.supplyPrice && v.cells.used < v.cells.max;
      return { detail: P.lackSupply(missing), local: canBuy ? `${P.tabs.market} · ${P.supply}` : "" };
    }
    let action = "";
    const yard = P.tabs.yard;
    if (n.k === "hull" && ["ok", "part", "half"].includes(repairPlan(v).k)) action = `${yard} · ${P.repair}`;
    if (n.k === "gun" || n.k === "plate") {
      const slot = n.k, plain = slot === "gun" ? "gun-plain" : "plate-plain";
      const available = (id: keyof typeof PARTS) => id !== plain && PARTS[id].slot === slot
        && v.cells.used <= v.cells.max - PARTS[v.parts[slot]].cells + PARTS[id].cells;
      const part = v.parts.owned.find(available) ?? port.yard.find((id) => available(id) && PARTS[id].price <= v.money);
      if (part !== undefined) action = `${yard} · ${v.parts.owned.includes(part) ? P.fit : P.buy} · ${PART_TEXT[part].name}`;
    }
    if (n.k === "mates" && port.guest !== null && port.guest.swap === null && v.money >= port.guest.fee) {
      action = `${P.tabs.pub} · ${P.crew.hire} · ${ROLE_TEXT[CREW[port.guest.id].role]}`;
    }
    if (n.k === "mood" && port.treat !== null && v.money >= port.treat) action = `${P.tabs.pub} · ${P.crew.treat}`;
    return { detail: "", local: action };
  }

  function updateLast(v: View, port: PortView, online: boolean): void {
    const plan = port.last, dream = v.captain.dream;
    const copy = env.copy, { T, GOOD_TEXT, PART_TEXT, DREAM_TEXT } = copy, P = T.port, L = T.last;
    last.hidden = plan === null || dream === null;
    if (plan === null || dream === null) { sure = false; return; }
    if (!plan.ok) sure = false;
    lastTime.textContent = [...supplyNote(plan, copy), tripTime(plan, copy)].join(" · ");
    lastBtn.hidden = !plan.ok;
    lastBtn.disabled = !online;
    const names = Object.entries(plan.pays.goods).filter(([, n]) => n > 0) as [GoodId, number][];
    // 채비에 드는 칸: 지금 실은 것이 아니라 다 갖췄을 때의 물건과 보급품
    const goods = plan.needs.reduce((sum, n) => sum + (lastGoods(n.k).length > 0 ? n.max : 0), 0);
    const shortJobs = plan.ok ? names.filter(([g, n]) => jobNeed(v, g) > 0 && (v.goods[g] ?? 0) - n < jobNeed(v, g)) : [];
    const tight = goods + plan.supply > v.cells.max, room = roomOf(v, port);
    // 기함과는 쇠공의 힘이 승패를 크게 가른다. 더 센 포를 두고도 안 달았으면 알린다.
    const better = dream === "fleet" && PARTS[v.parts.gun].iron === 0 ? (["gun-star", "gun-red"] as const).find((id) => v.parts.owned.includes(id)) : undefined;
    const sig = JSON.stringify([env.epoch, dream, plan.needs, plan.ok ? plan.pays.money : null, plan.ok ? names : null, shortJobs, tight, room, better, v.supply, plan.supply]);
    if (sig !== lastSig) sure = false; // 다른 창에서 내는 것이 달라졌으면 처음부터 다시 묻는다
    lastText.textContent = sure ? L.sure : L.go;
    const adviceRows = plan.ok ? [] : plan.needs.filter((n) => n.n < n.max).map((n) => ({ n, ...advice(v, port, n) }));
    const adviceSig = JSON.stringify(adviceRows);
    if (sig === lastSig && adviceSig === lastAdviceSig && lastCopyRevision === env.copyRevision) return;
    lastSig = sig;
    lastAdviceSig = adviceSig;
    lastCopyRevision = env.copyRevision;
    lastName.textContent = T.dream.last(DREAM_TEXT[dream].last);
    const first = adviceRows.find((row) => row.local !== "");
    const prioritized = first === undefined ? adviceRows : [first, ...adviceRows.filter((row) => row !== first)];
    needs.hidden = prioritized.length === 0;
    needs.replaceChildren(...prioritized.map(({ n, detail, local }, i) => {
      const row = needLine(n.k, n.n, n.max, copy);
      if (detail !== "") row.append(make("p", "dim", detail));
      if (local !== "") {
        const line = make("p");
        line.append(i === 0 ? make("strong", "", local) : local);
        row.append(line);
      }
      return row;
    }));
    const notes = [
      ...(plan.ok && (plan.pays.money > 0 || names.length > 0) ? [L.pays(T.list([...(plan.pays.money > 0 ? [P.won(plan.pays.money)] : []), ...names.map(([g, n]) => P.quantity(GOOD_TEXT[g].name, n))]))] : []),
      ...shortJobs.map(([g]) => L.jobGoods(GOOD_TEXT[g].name)),
      ...(tight ? [L.room] : []),
      ...(room === null ? [] : [L.cells(room.cells), ...(room.sell ? [L.byWay.sell] : []), ...(room.drop ? [L.byWay.drop] : []), ...(room.job ? [L.byWay.job] : [])]),
      ...(plan.ok ? [L.back] : []),
    ];
    lastNotes.replaceChildren(...(better === undefined ? [] : [make("p", "", L.betterGun(PART_TEXT[better].name))]), ...notes.map((s) => make("p", "dim", s)));
  }

  const rows = new Map<string, { el: HTMLElement; btn: HTMLButtonElement; name: HTMLElement; time: HTMLElement; hints: HTMLElement; said: string }>();
  function rowOf(to: string) {
    let row = rows.get(to);
    if (row === undefined) {
      const box = make("div", "item");
      box.dataset.to = to;
      const btn = actButton("", () => env.act({ type: "depart", to }));
      btn.className = "act";
      btn.dataset.to = to;
      const name = make("span", "name"), time = make("small"), hints = make("span", "hints");
      btn.append(name, time, hints);
      box.append(btn);
      row = { el: box, btn, name, time, hints, said: "" };
      rows.set(to, row);
    }
    return row;
  }

  /** 넷째 꿈은 보급품이 모자라면 떠나지 못한다. 다른 채비가 다 찼을 때 더 실어야 하는 수. */
  function lackOf(port: PortView): number {
    const all = port.last?.needs ?? [], supply = all.find((n) => n.k === "supply");
    return supply === undefined || all.some((n) => n !== supply && n.n < n.max) ? 0 : Math.max(0, supply.max - supply.n);
  }
  /** 그 보급품을 실을 칸이 모자라면 몇 칸인지와, 가진 짐마다 비울 방법. */
  function roomOf(v: View, port: PortView) {
    const cells = lackOf(port) - (v.cells.max - v.cells.used);
    if (cells <= 0) return null;
    const held = (Object.keys(v.goods) as GoodId[]).filter((g) => (v.goods[g] ?? 0) > 0), spare = held.filter((g) => (v.goods[g] ?? 0) > jobNeed(v, g));
    return {
      cells,
      sell: spare.some((g) => port.goods.some((x) => x.good === g)),
      drop: spare.some((g) => port.drops.includes(g)),
      job: held.some((g) => jobNeed(v, g) > 0) || v.jobs.some((j) => j.cells > 0),
    };
  }

  function update(v: View, port: PortView, online: boolean): void {
    const copy = env.copy, { T, LINES } = copy, P = T.port;
    const relabel = revision !== env.copyRevision;
    if (relabel) {
      revision = env.copyRevision;
      hull.head.textContent = P.wornHull;
      hull.label.textContent = P.repair;
      tailNote.textContent = P.tailNote;
    }
    updateLast(v, port, online);
    const lack = lackOf(port), short = lack > 0 || v.supply < Math.max(0, port.explore?.supply ?? 0, port.last?.ok ? port.last.supply : 0, ...port.departs.map((d) => d.supply)), worn = v.hull < RULES.hullMax / 2;
    // 준비할 것이 있으면 갑판장의 말 대신 할 일을 바로 보인다.
    bosun.el.hidden = short || worn;
    // 안개 해역이나 먼 바다에 처음 나설 때는 보급품이 더 든다고 먼저 말한다.
    const newTo = (region: "fog" | "far" | "off"): boolean => !v.ports.some((p) => p.region === region && p.known) && port.departs.some((d) => d.supply > RULES.region.near.supply && v.ports.some((p) => p.id === d.to && p.region === region)); // 보급을 덜 쓰는 선원이 타면 안개 길도 하나면 된다
    bosun.set("face-bosun", P.bosun, newTo("off") ? LINES.offTrip : newTo("far") ? LINES.farTrip : newTo("fog") ? LINES.fogTrip : LINES.depart[v.arrivals % LINES.depart.length]);
    prep.hidden = !short && !worn;

    // 보급품: 다섯 개가 안 되면 한 개, 그것도 안 되면 막고 까닭을 적는다.
    const free = v.cells.max - v.cells.used, can = (n: number): boolean => v.money >= RULES.supplyPrice * n && free >= n;
    supply.row.hidden = !short;
    supply.head.textContent = lack > 0 ? P.lackSupply(lack) : supplyWarn(v, copy); // 선원이 타면 사기 이야기까지 붙는다
    const nextSupply = lack > 0 && lack < 5 ? (can(lack) ? lack : 1) : can(5) ? 5 : 1; // 마지막 항해에 모자란 만큼만 권한다
    supply.state.textContent = P.quantity(P.supply, v.supply);
    if (relabel || supplyN !== nextSupply) {
      supplyN = nextSupply;
      const quantity = P.pieces(supplyN), price = P.won(RULES.supplyPrice * supplyN);
      supply.label.textContent = quantity;
      supply.price.textContent = price;
      supply.btn.setAttribute("aria-label", P.tradeLabel(P.supply, quantity, price));
    }
    supply.btn.disabled = !online || !can(1);
    supply.note.textContent = can(1) ? "" : free < 1 ? P.full : P.poor;
    supply.note.hidden = can(1);

    const fix = repairPlan(v);
    hull.row.hidden = !worn;
    hull.state.textContent = P.hull(v.hull, RULES.hullMax);
    hull.price.textContent = P.won(fix.cost);
    hull.btn.disabled = !online || fix.k === "poor" || fix.k === "fixed";
    hull.note.textContent = repairNote(fix.k, copy);
    hull.note.hidden = hull.note.textContent === "";

    // 끝낼 의뢰가 있는 곳이 맨 위로 온다.
    const due = (to: string): number => (dueAt(v, to).length > 0 ? 0 : 1);
    const nodes = [...port.departs].sort((a, b) => due(a.to) - due(b.to)).map((d) => {
      const row = rowOf(d.to);
      row.name.textContent = portName(v, copy, d.to);
      row.time.textContent = [...supplyNote(d, copy), tripTime(d, copy)].join(" · ");
      // 귀띔은 한 줄에 하나씩 쌓지 않고 조각으로 잇는다. 갈 곳이 넷이어도 한눈에 들어오게.
      const hints = hintLines(v, copy, d.to), said = hints.join("\n");
      if (said !== row.said) row.hints.replaceChildren(...hints.flatMap((h) => [make("span", "", h), " "]));
      row.said = said;
      row.hints.hidden = said === "";
      row.btn.disabled = !online;
      return row.el;
    });
    syncRows(host, nodes);
    offPort = v.ports.find((p) => p.id === port.id)?.region === "off";
    huntName.textContent = offPort ? T.offmap.find : T.sea.seeking;
    huntRow.hidden = port.explore === null;
    huntTime.textContent = port.explore === null ? "" : [...supplyNote(port.explore, copy), tripTime(port.explore, copy)].join(" · ");
    hunt.disabled = !online;
    tailNote.hidden = v.tailwindMs <= 0;
  }

  return { el, update, leave: () => { sure = false; lastText.textContent = env.copy.T.last.go; } }; // 칸을 옮기면 묻던 것이 풀린다
}
