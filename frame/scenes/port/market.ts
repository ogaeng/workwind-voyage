import type { GoodId, View } from "../../../shared/schema";
import { bondOf } from "../../../shared/game/bond";
import { type Deal, dealOf, jobNeed, jobShort, leadHeld, spareOf, worthCount } from "../../../shared/game/hints";
import { lastReserve } from "../../../shared/game/last";
import { GOODS, RULES } from "../../../shared/game/rules";
import { supplyFor } from "../../../shared/game/ship";
import type { Env } from "../../app";
import { icon } from "../../draw/icons";
import { actButton, goodPic, keepFocus, make, ownedBadge, portName, sayBox, syncRows } from "../bits";
import { play } from "../motion";
import { isSaver } from "../../draw/screen";
import type { PortView, Tab } from "./tab";

const goodIds = Object.keys(GOODS) as GoodId[];
type Quote = { good: GoodId; mode: Mode } | { count: number };

/** 위에 작은 글, 아래에 값이 있는 단추. 읽을 때는 물건 이름도 들린다. */
function priceButton(env: Env, quote: Quote, onClick: () => void): { btn: HTMLButtonElement; setPrice(won: number): void } {
  const btn = actButton("mode" in quote ? quote.mode : "supply", onClick), label = make("small"), price = make("span");
  let previous: number | undefined, revision = -1;
  btn.className = "price";
  btn.append(label, price);
  return { btn, setPrice(won) {
    if (previous === won && revision === env.copyRevision) return;
    previous = won;
    revision = env.copyRevision;
    const { T, GOOD_TEXT, short } = env.copy, P = T.port;
    const [what, action, visible] = "mode" in quote
      ? [GOOD_TEXT[quote.good].name, P[quote.mode], short.get(`ui/port/${quote.mode}`)]
      : [P.supply, P.pieces(quote.count), undefined];
    const text = P.won(won);
    label.textContent = visible ?? action;
    price.textContent = text;
    btn.setAttribute("aria-label", P.tradeLabel(what, action, text));
  } };
}

type Mode = "buy" | "sell";
const COUNTS = ["1", "5", "gain", "max"] as const;

/** 이번 정박에 싣고 온 물건과, 다른 항구에 팔면 남는 물건의 차례. 해도를 보고 와도 줄이 뒤바뀌지 않게 화면 밖에서 기억한다. */
export type Shelf = { stay: string; held: GoodId[]; gain: GoodId[] };

export function marketTab(env: Env, shelf: Shelf): Tab {
  let last: { v: View; online: boolean } | null = null, revision = -1;
  let expanded: { good: GoodId; mode: Mode } | null = null;
  /** 첫 정박에서 처음 권한 물건. 맨 위에 두고, 사고 난 뒤에도 자리를 지킨다. */
  let first: GoodId | null = null;

  // ── 뼈대: 갑판장의 말, 물건 줄, 보급품 줄 ──
  const el = make("div");
  const bosun = sayBox(env);
  bosun.el.classList.add("tight");
  const leadLine = make("p", "lead");
  const fullLine = make("p", "lead");
  const goodsHost = make("div");

  const supplyRow = make("div", "item trade");
  supplyRow.dataset.row = "supply";
  const supplyPic = make("div", "pic");
  const supplyCount = ownedBadge(env);
  supplyPic.append(icon("keg", 30), supplyCount.el);
  const supplyMid = make("div", "mid"), supplyName = make("span", "name"), supplyNote = make("span", "dim");
  supplyMid.append(supplyName, supplyNote);
  const supplyBtns = [1, 5].map((count) => {
    const button = priceButton(env, { count }, () => env.act({ type: "supply", count }));
    button.btn.classList.add("buy");
    return { ...button, count };
  });
  // 세 항해 몫보다 많이 실었으면 남는 것을 산 값 그대로 되판다. 창고를 보급품이 차지하지 않게.
  const supplyMore = make("div", "more"), supplySellBox = make("div", "counts");
  supplySellBox.dataset.mode = "sell";
  let surplus = 0;
  const supplySell = actButton("sellSupply", () => { if (surplus > 0) env.act({ type: "sellSupply", count: surplus }); });
  supplySell.className = "price";
  const supplySellLabel = make("span"), supplySellWon = make("small");
  supplySell.append(supplySellLabel, supplySellWon);
  supplySellBox.append(supplySell);
  supplyMore.append(supplySellBox);
  supplyMore.hidden = true;
  supplyRow.append(supplyPic, supplyMid, ...supplyBtns.map((b) => b.btn), supplyMore);
  // ── 여기서 안 사는 짐: 지도 밖의 항구에서만 내려 둘 수 있다. 되찾을 수 없어 한 번 더 묻는다 ──
  const dropHost = make("div"), dropList = make("div"), dropHead = make("h3"), dropTold = make("p", "dim warn");
  type Asked = { good: GoodId; n: number; revision: number; stay: string; epoch?: string };
  let asked: Asked | null = null, sent: Asked | null = null, stale = false; // sent: 보냈으나 아직 답을 못 받은 것
  dropHost.dataset.drops = "";
  dropTold.setAttribute("role", "status");
  dropHost.append(dropHead, dropTold, dropList);
  function makeDrop(good: GoodId) {
    const row = make("div", "item trade drop"), pic = goodPic(env, good), mid = make("div", "mid"), job = make("span", "need"), head = make("div", "head"), name = make("span", "name");
    row.dataset.drop = good;
    head.append(name);
    mid.append(head, job);
    const go = actButton("dropAsk", () => {
      if (last === null) return;
      stale = false;
      asked = { good, n: last.v.goods[good] ?? 0, revision: last.v.revision, stay: stayOf(last.v), epoch: env.epoch };
      refresh();
      yes.focus({ preventScroll: true });
    });
    go.className = "small";
    const readName = make("i", "sr"), goLabel = document.createTextNode("");
    go.append(readName, goLabel);
    const more = make("div", "more"), sure = make("p", "dim warn"), btns = make("div", "counts");
    const yes = actButton("drop", () => {
      const at = asked;
      if (at === null || !env.act({ type: "drop", good }, at.revision)) return;
      sent = at;
      asked = null;
    }), no = actButton("dropNo", () => { asked = null; refresh(); go.focus({ preventScroll: true }); });
    yes.className = "price"; no.className = "small";
    btns.append(yes, no);
    more.append(sure, btns);
    row.append(pic.el, mid, go, more);
    return { el: row, pic, job, name, go, readName, goLabel, more, sure, yes, no, revision: -1 };
  }
  const drops = new Map<GoodId, ReturnType<typeof makeDrop>>();
  const stayOf = (v: View): string => `${v.port?.id}|${v.arrivals}`;
  function syncDrops(v: View, port: PortView, online: boolean): void {
    const { T, GOOD_TEXT } = env.copy, D = T.port.drop;
    // 묻는 사이에 무엇이든 달라졌으면 접고 까닭을 적는다. 다른 항구에 왔으면 말없이 접는다.
    if (asked !== null && (asked.epoch !== env.epoch || asked.revision !== v.revision || asked.n !== (v.goods[asked.good] ?? 0))) { stale = asked.stay === stayOf(v); asked = null; }
    if (sent !== null && (sent.epoch !== env.epoch || sent.revision !== v.revision)) { if ((v.goods[sent.good] ?? 0) > 0) stale = sent.stay === stayOf(v); sent = null; }
    dropTold.hidden = !stale;
    dropHost.hidden = port.drops.length === 0 && !stale;
    syncRows(dropList, port.drops.map((good) => {
      let row = drops.get(good);
      if (row === undefined) { row = makeDrop(good); drops.set(good, row); }
      const name = GOOD_TEXT[good].name, n = v.goods[good] ?? 0, open = asked?.good === good;
      if (row.revision !== revision) {
        row.revision = revision;
        row.name.textContent = name;
        row.job.textContent = D.job;
        row.readName.textContent = `${name} `;
        row.goLabel.data = D.go;
        row.no.textContent = D.no;
        row.yes.textContent = D.yes;
      }
      row.pic.update(n);
      row.job.hidden = jobNeed(v, good) === 0;
      row.go.hidden = open;
      row.go.disabled = !online;
      row.more.hidden = !open;
      row.sure.textContent = D.sure(name, n);
      row.yes.disabled = !online;
      return row.el;
    }));
  }
  el.append(bosun.el, leadLine, fullLine, goodsHost, supplyRow, dropHost);

  function toggle(good: GoodId, mode: Mode): void {
    expanded = expanded?.good === good && expanded.mode === mode ? null : { good, mode };
    refresh();
    if (expanded !== null) rows.get(good)?.el.scrollIntoView({ block: "nearest" }); // 맨 아래 줄이면 펼친 것이 화면 밖에 숨는다
  }

  function makeRow(good: GoodId) {
    const row = make("div", "item trade");
    row.dataset.good = good;
    const pic = goodPic(env, good);
    const mid = make("div", "mid");
    const head = make("div", "head"), name = make("span", "name"), tag = make("span", "tag");
    head.append(name, tag);
    const deal = make("span", "deal");
    const need = make("span", "need");
    mid.append(head, deal, need);
    const buy = priceButton(env, { good, mode: "buy" }, () => toggle(good, "buy"));
    const sell = priceButton(env, { good, mode: "sell" }, () => toggle(good, "sell"));
    buy.btn.classList.add("buy");
    sell.btn.classList.add("sell");

    // 펼치면 나오는 것: 언제 본 값인지, 손해 경고, 개수 단추
    const more = make("div", "more");
    more.hidden = true;
    const seen = make("p", "dim"), warn = make("p", "dim warn"), counts = make("div", "counts");
    const n = { gain: 0, max: 0 };
    const countBtns = COUNTS.map((which) => {
      const btn = make("button", "price"), label = make("span"), total = make("small"), keep = make("small");
      btn.dataset.count = which;
      keep.hidden = true;
      keep.setAttribute("aria-hidden", "true");
      btn.append(label, total, keep);
      btn.addEventListener("click", () => {
        if (expanded?.good !== good) return;
        const count = which === "max" ? n.max : which === "gain" ? n.gain : Number(which);
        if (count > 0) env.act({ type: expanded.mode, good, count });
        // 이득 단추는 사고 나면 사라진다. 두 번 눌러도 그 자리에 온 "전부"가 눌리지 않게 바로 접는다.
        if (which === "gain") {
          expanded = null;
          keepFocus(row, refresh);
        }
      });
      counts.append(btn);
      return { btn, label, total, keep };
    });
    more.append(seen, warn, counts);
    row.append(pic.el, mid, buy.btn, sell.btn, more);
    return { el: row, pic, name, tag, deal, need, buy, sell, more, seen, warn, counts, countBtns, n, have: null as number | null, revision: -1, expandedRevision: -1 };
  }
  type Row = ReturnType<typeof makeRow>;
  const rows = new Map<GoodId, Row>();

  /** 누른 직후에도 펼친 것이 바로 보이게 다시 그린다. */
  function refresh(): void {
    if (last !== null && last.v.port !== null) update(last.v, last.v.port, last.online);
  }

  function dealText(v: View, d: Deal): string {
    const copy = env.copy, P = copy.T.port;
    if (d.k === "gain") return P.deal.gain(portName(v, copy, d.to), d.gain);
    return d.k === "there" ? P.deal.there(portName(v, copy, d.to)) : P.deal[d.k];
  }

  /** 갑판장의 말: 첫 항해는 첫말, 그다음 항구의 길잡이, 그다음 항구 소개나 다시 온 말. */
  function say(v: View, port: PortView): void {
    const copy = env.copy, { T, LINES, TIPS, cat, DREAM_TEXT, GOOD_TEXT } = copy, P = T.port;
    const tip = v.tip === null ? undefined : TIPS[v.tip];
    const text = cat.ports.find((p) => p.id === port.id), bond = bondOf(v, port.id);
    const memo = v.ports.find((p) => p.id === port.id)?.memo ?? null;
    let line = "";
    const before = v.captain.past.at(-1); // 둘째 선장은 지난 선장의 꿈에 따라 다른 첫말을 듣는다
    if (v.arrivals === 0) line = before === undefined ? LINES.first : DREAM_TEXT[before.dream].next;
    else if (tip !== undefined && v.tip !== "pier") line = tip; // 부두 귀띔은 처음 온 항구의 소개말을 밀어내지 않게 할 일 줄에 적는다
    else if (text !== undefined) {
      if (memo === null) line = text.text;
      else if (bond > bondOf(v, port.id, v.arrivals)) line = bond === 3 ? LINES.bond3 : LINES.bond2; // 이번에 막 단골이 되었다
      else line = text.again[v.arrivals % text.again.length];
    }
    bosun.set("face-bosun", P.bosun, line);
    // 첫 항해에는 첫말 아래에 할 일을 짚어 준다. 무엇을 사서 어디로 갈지까지 말한다.
    let todo = "";
    if (v.arrivals === 0) {
      // 의뢰부터 맡아도 아직 살 수 있으면 무엇을 살지 계속 짚는다.
      if (v.lead === null) todo = v.tip === "buy" ? P.leadNone : tip ?? "";
      else todo = (leadHeld(v) ? P.leadGo : P.lead)(GOOD_TEXT[v.lead.good].name, portName(v, copy, v.lead.to));
    }
    if (v.tip === "pier" && tip !== undefined) todo = tip;
    // 첫 안개 항구에서는 물건이 항구마다 다르다고, 첫 먼 바다 항구에서는 숨은 섬을 어떻게 찾는지 알린다.
    for (const [region, said] of [["fog", LINES.fogIn], ["far", LINES.farIn], ["off", LINES.offIn]] as const) {
      const been = v.ports.filter((p) => p.region === region && p.known);
      if (been.length === 1 && been[0].id === port.id && memo === null) todo = said;
    }
    leadLine.hidden = todo === "";
    leadLine.textContent = todo;
  }

  function expand(row: Row, good: GoodId, mode: Mode, totals: number[], d: Deal, v: View, online: boolean): void {
    const copy = env.copy, { T, GOOD_TEXT } = copy, P = T.port;
    const relabel = row.expandedRevision !== revision;
    row.expandedRevision = revision;
    const best = d.k === "unknown" ? null : d;
    const name = best === null ? "" : portName(v, copy, best.to);
    const buying = mode === "buy", need = jobNeed(v, good);
    // 팔 때의 "전부"는 의뢰에 쓸 것을 남긴다. 1개와 5개는 가진 만큼 팔 수 있다.
    const all = buying ? totals.length : Math.min(totals.length, spareOf(v, good));
    // 살 때: 의뢰에 쓸 것과, 가장 비싸게 본 항구에 팔아 남는 데까지를 알려 준다. 시세를 모르면 말하지 않는다.
    const gain = !buying || best === null ? null : worthCount(v, good, totals, best.won);
    row.n.gain = gain?.all ?? 0;
    row.n.max = all;
    const nth = (k: number): number => totals[k - 1] - (k > 1 ? totals[k - 2] : 0);
    const seen = [best === null ? "" : P.seenAt(name, best.won, best.trips), all > 1 ? `${P.all(all)} · ${P.lastOne(nth(all))}` : ""].filter((s) => s !== "");
    row.seen.hidden = seen.length === 0;
    row.seen.textContent = seen.join("\n");
    let warning = "";
    if (!buying) warning = [need === 0 ? "" : all === 0 ? P.keepAll : P.keep(need), all >= RULES.swing ? P.warnSell : ""].filter((s) => s !== "").join("\n");
    else if (gain === null || gain.all >= all) warning = "";
    else if (gain.all === 0) warning = P.warnAll(name);
    else warning = gain.all === gain.jobs ? P.warnNeed(gain.jobs) : P.warnSome(gain.all, gain.jobs === 0 ? name : null);
    row.warn.hidden = warning === "";
    row.warn.textContent = warning;
    row.counts.dataset.mode = mode;
    const sizes = [1, 5, row.n.gain, all];
    const reserve = buying ? 0 : lastReserve(v, good);
    const keepNote = reserve === 0 ? "" : T.last.keepForLast(reserve);
    const spare = (v.goods[good] ?? 0) - reserve;
    row.countBtns.forEach(({ btn, label, total, keep }, i) => {
      const k = sizes[i], which = COUNTS[i];
      if (which === "gain") btn.hidden = k === 0 || k === 1 || k === 5 || k === all;
      if (which === "max") btn.hidden = all <= 1 || all === 5; // 같은 단추가 둘이 되지 않게
      btn.disabled = !online || k > totals.length;
      const quantity = which === "gain" ? P.gainCount(k) : which === "max" ? P.all(k) : P.pieces(k);
      const price = k >= 1 && k <= totals.length ? P.won(totals[k - 1]) : "";
      const note = k > spare && k <= totals.length ? keepNote : "";
      if (relabel || label.textContent !== quantity || total.textContent !== price || keep.textContent !== note) {
        label.textContent = quantity;
        total.textContent = price;
        keep.textContent = note;
        keep.hidden = note === "";
        const name = P.tradeLabel(GOOD_TEXT[good].name, quantity, price);
        btn.setAttribute("aria-label", note === "" ? name : `${name} · ${note}`);
      }
    });
  }

  /** 줄 위에 글을 잠깐 띄운다. 화면을 읽는 기기에는 돈 칸이 이미 알린다. */
  const flyers = new Map<HTMLElement, number>();
  function fly(row: HTMLElement, won: number): void {
    const old = row.querySelector<HTMLElement>(".fly");
    if (old !== null) { flyers.delete(old); old.remove(); }
    if (isSaver()) return;
    const el = make("span", "fly", env.copy.T.port.got(won));
    const remove = (): void => { flyers.delete(el); el.remove(); };
    el.setAttribute("aria-hidden", "true");
    el.addEventListener("animationend", remove, { once: true });
    setTimeout(remove, 1600); // 가려진 동안에는 끝났다는 소식이 안 올 수 있다
    flyers.set(el, won);
    row.append(el);
  }

  function update(v: View, port: PortView, online: boolean): void {
    const { T, GOOD_TEXT } = env.copy, P = T.port;
    const relabel = revision !== env.copyRevision;
    if (relabel) {
      revision = env.copyRevision;
      supplyName.textContent = P.supply;
      dropHead.textContent = P.drop.title;
      dropTold.textContent = P.drop.changed;
      for (const { setPrice, count } of supplyBtns) setPrice(RULES.supplyPrice * count);
      for (const [el, won] of flyers) el.textContent = P.got(won);
    }
    const was = last?.v ?? null;
    last = { v, online };
    say(v, port);
    const free = v.cells.max - v.cells.used;
    // 보급품도 한 칸에 하나다. 세 항해 몫보다 많이 실었으면 찬 창고의 까닭으로 함께 적는다.
    // 몫은 여기서 바로 가는 길과, 이 배로 열린 해역 가운데 가장 많이 드는 곳으로 센다. 가까운 항구에서 먼 바다 몫을 넉넉하다고 하지 않게.
    const opened = (["fog", "far", "off"] as const).filter((r) => v[r] !== "no").map((r) => supplyFor(v, r));
    const need = Math.max(1, ...port.departs.map((d) => d.supply), ...opened, port.explore?.supply ?? 0);
    fullLine.textContent = free > 0 ? "" : v.supply > need * 3 ? P.fullSupply(v.supply) : P.full;
    const trips = Math.floor(v.supply / need); // 가장 많이 드는 길로 센 몫
    supplyNote.textContent = trips > 5 ? P.supplyMany(trips) : v.ports.find((p) => p.id === port.id)?.region === "off" ? P.supplyOff(supplyFor(v, "off"), port.explore?.supply ?? RULES.offExplore.supply) : v.grade > 2 ? P.supplyFar(supplyFor(v, "fog"), supplyFor(v, "far")) : v.ports.some((p) => p.region === "fog" && (p.id === port.id || port.departs.some((d) => d.to === p.id))) ? P.supplyFog(supplyFor(v, "fog")) : P.supplyNote;
    fullLine.hidden = free > 0; // 줄마다 되풀이하지 않고 한 번만 말한다

    // 첫 정박에 권한 물건을 맨 위에 둔다. 아무것도 싣기 전에 권할 것이 바뀌면(의뢰를 맡음) 따라가고, 사고 난 뒤에는 자리를 지킨다.
    const loaded = goodIds.some((x) => (v.goods[x] ?? 0) > 0);
    first = v.arrivals > 0 ? null : loaded ? first ?? v.lead?.good ?? null : v.lead?.good ?? first;
    // 싣고 온 짐부터, 그 가운데 여기가 제일 비싼 것부터 보인다. 그다음은 다른 항구에 팔면 많이 남는 것부터.
    // 닿은 때에 정해 두어 사고파는 동안 줄이 움직이지 않는다.
    const stay = `${port.id}|${v.arrivals}`;
    if (shelf.stay !== stay) {
      const held = goodIds.filter((x) => (v.goods[x] ?? 0) > 0), here = held.filter((x) => dealOf(v, x).k === "here");
      const gain = (x: GoodId): number => { const d = dealOf(v, x); return d.k === "gain" ? d.gain : 0; };
      shelf.stay = stay;
      shelf.held = [...here, ...held.filter((x) => !here.includes(x))];
      shelf.gain = goodIds.filter((x) => !held.includes(x) && gain(x) > 0).sort((a, b) => gain(b) - gain(a));
    }
    const top = first === null ? [...shelf.held, ...shelf.gain] : [first];
    // 같은 정박에서 한 물건만 줄고 돈이 늘었으면 판 것이다. 그 줄 위에 받은 돈을 잠깐 띄운다. 의뢰를 건넨 것(맡은 의뢰가 줆)은 빼고 본다.
    const sold = was === null || stayOf(was) !== stayOf(v) || v.money <= was.money || v.jobs.length !== was.jobs.length ? [] : goodIds.filter((x) => (v.goods[x] ?? 0) < (was.goods[x] ?? 0));
    const paid = sold.length === 1 ? { good: sold[0], won: v.money - was!.money } : null;
    const nodes: HTMLElement[] = [];
    for (const good of [...top, ...goodIds.filter((x) => !top.includes(x))]) {
      const g = port.goods.find((x) => x.good === good);
      if (g === undefined) continue;
      let row = rows.get(good);
      if (row === undefined) {
        row = makeRow(good);
        rows.set(good, row);
      }
      nodes.push(row.el);
      if (row.revision !== revision) {
        row.revision = revision;
        row.name.textContent = GOOD_TEXT[good].name;
      }

      // 내가 사고팔아 값이 움직였으면 특산이나 비싸게 팔림 대신 그 까닭을 보인다.
      const swung = (g.swing === "up" && g.mark !== "want") || (g.swing === "down" && g.mark !== "special");
      row.tag.hidden = !swung && g.mark === "plain";
      row.tag.textContent = swung ? (g.swing === "up" ? P.dear : P.cheap) : g.mark === "special" ? P.special : g.mark === "want" ? P.want : "";
      row.tag.className = swung ? "tag swing" : g.mark === "want" ? "tag want" : "tag";

      const have = v.goods[good] ?? 0;
      row.pic.update(have);
      const im = row.pic.icon();
      if (row.have !== null && row.have !== have && im !== null) play(im, have > row.have ? "hopIn" : "hopOut");
      if (paid?.good === good) fly(row.el, paid.won);
      row.have = have;

      // 형편 한 줄. 돈이 모자라 못 사면 그 말이 먼저지만, 이득이 나면 덧붙이고, 가진 것이 있으면 팔 곳을 말한다.
      const d = dealOf(v, good), poor = g.buyTotals.length === 0 && free > 0;
      row.deal.textContent = !poor || d.k === "here" || d.k === "there" ? dealText(v, d) : d.k === "gain" ? `${dealText(v, d)} · ${P.poor}` : P.poor;
      row.deal.className = d.k === "gain" ? "deal up" : "deal";

      // 의뢰에 쓸 것이 모자라면 손해라는 말 대신 몇 개가 필요한지만 보인다.
      row.deal.hidden = d.k === "loss" && !poor && jobShort(v, good) > 0;

      const need = jobNeed(v, good);
      row.need.textContent = need === 0 ? "" : P.need(need, v.goods[good] ?? 0);
      row.need.hidden = need === 0;

      row.buy.setPrice(g.buy);
      row.sell.setPrice(g.sell);
      row.buy.btn.disabled = !online || g.buyTotals.length === 0;
      row.sell.btn.disabled = !online || g.sellTotals.length === 0;

      // 한 번에 하나만 펼친다. 더 살 수도 팔 수도 없게 되면 접는다.
      const totals = expanded?.good !== good ? [] : expanded.mode === "buy" ? g.buyTotals : g.sellTotals;
      if (expanded?.good === good && totals.length === 0) expanded = null;
      const mode = expanded?.good === good ? expanded.mode : null;
      row.more.hidden = mode === null;
      row.buy.btn.setAttribute("aria-expanded", String(mode === "buy"));
      row.sell.btn.setAttribute("aria-expanded", String(mode === "sell"));
      if (mode !== null) expand(row, good, mode, totals, d, v, online);
    }
    syncRows(goodsHost, nodes);
    syncDrops(v, port, online);

    // 보급품: 돈과 빈 칸이 되는 만큼만 누를 수 있다.
    supplyCount.update(v.supply);
    for (const { btn, count } of supplyBtns) btn.disabled = !online || v.money < RULES.supplyPrice * count || free < count;
    const nextSurplus = Math.max(0, v.supply - need * 3);
    supplyMore.hidden = nextSurplus === 0;
    supplySell.disabled = !online;
    if (relabel || surplus !== nextSurplus) {
      surplus = nextSurplus;
      const sellLabel = P.supplySell(surplus), sellWon = P.won(surplus * RULES.supplyPrice);
      supplySellLabel.textContent = sellLabel;
      supplySellWon.textContent = `${sellWon} · ${P.supplyKeep}`;
      supplySell.setAttribute("aria-label", `${P.tradeLabel(P.supply, sellLabel, sellWon)} · ${P.supplyKeep}`);
    }
  }

  return { el, update, leave: () => { asked = null; stale = false; refresh(); } };
}
