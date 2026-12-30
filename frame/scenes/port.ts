import type { View } from "../../shared/schema";
import type { Copy } from "../copy";
import type { Env, Scene } from "../app";
import { bondOf, type Bond } from "../../shared/game/bond";
import { drawPort } from "../draw/port";
import { lookOf, type ShipLook } from "../draw/ship";
import { rollNumber } from "./motion";
import { mountStage } from "../draw/stage";
import { actButton, giftLine, make, markOf, portName, topBar } from "./bits";
import { jobsAt } from "../../shared/game/jobstate";
import { captainNews } from "./captain";
import { icon } from "../draw/icons";
import type { Tab } from "./port/tab";
import { marketTab, type Shelf } from "./port/market";
import { pubTab } from "./port/pub";
import type { Heard } from "./port/tales";
import { pierTab } from "./port/pier";
import { yardTab } from "./port/yard";
import { departTab } from "./port/depart";


const CHEER_MS = 2500; // style.css의 cheer와 같다
const TAB_NAMES = ["market", "pub", "pier", "yard", "depart"] as const;
type TabName = (typeof TAB_NAMES)[number];

export function portScene(): (env: Env) => Scene {
  let kept: { stay: string; tab: TabName } | null = null; // 해도나 일지를 보고 오면 보던 칸으로 돌아간다
  /** 이 정박에 들어올 때의 배. 더 큰 배를 산 순간 새 해역의 장면이 먼저 뜨거나 해도를 보고 와도 이어진다. */
  let came: { stay: string; grade: number } | null = null, cheered = false;
  const stories: Heard = { stay: "", before: new Map() };
  const shelf: Shelf = { stay: "", held: [], gain: [] };
  const stayOf = (v: View): string => `${v.port?.id}|${v.arrivals}`;
  return (env: Env): Scene => {
    // ── 상태 ──
    let lastV: View | null = null;

    // ── 뼈대 ──
    const el = document.createElement("section");
    el.className = "scene";
    el.dataset.scene = "port";

    // 그림은 위에, 글과 단추는 아래.
    const canvas = document.createElement("canvas");

    const hud = topBar([{ icon: "coin", label: "" }, { icon: "crate", label: "" }]);
    const [money, hold] = hud.values;
    /** 항구 주인의 깃발. 이름 앞에 꽂는다. */
    const ownerFlag = make("i", "flag");
    ownerFlag.hidden = true;
    hud.el.prepend(ownerFlag);
    let flagOf: string | null = null;
    const flagName = make("i", "sr");
    const rollMoney = rollNumber((n) => { money.textContent = env.copy.T.port.won(n); });

    const panel = document.createElement("div");
    panel.className = "panel";
    const body = document.createElement("div");
    body.className = "body";
    panel.append(body);

    const nav = document.createElement("nav");
    nav.className = "tabs";
    const tabBtns = new Map<TabName, { btn: HTMLButtonElement; label: HTMLElement; full: HTMLElement }>();
    for (const name of TAB_NAMES) {
      const b = document.createElement("button");
      b.dataset.tab = name;
      const label = make("span"), full = make("span", "sr");
      b.append(icon(name), label, full);
      b.setAttribute("aria-pressed", "false");
      b.addEventListener("click", () => selectTab(name));
      tabBtns.set(name, { btn: b, label, full });
      nav.append(b);
    }
    el.append(canvas, hud.el, panel, nav);
    let berth: { id: string; bond: Bond; step: number; ship: ShipLook } | null = null;
    const stop = mountStage(canvas, el, panel, "top", (g, ms) => {
      g.fillStyle = "#0e1836";
      g.fillRect(0, 0, g.canvas.width, g.canvas.height);
      // 단골이 되면 항구가 꾸며지고, 산 돛과 창고는 부두의 내 배에 바로 보인다.
      if (berth) drawPort(g, env.art, berth.id, berth.bond, berth.step, berth.ship, ms / 1000, 0.55, 26);
    });

    // ── 방금 마친 의뢰: 이번 정박에 받은 삯과 덤. 시장과 부두 위에 보인다 ──
    let tab: TabName = "market";
    let paidSig = "";
    type PaidJob = { pay: number; e: Extract<View["log"][number], { k: "job" }> };
    const doneJobs = (v: View): PaidJob[] =>
      v.log.flatMap((e) => (e.k === "job" && e.n === v.arrivals && e.pay !== undefined ? [{ pay: e.pay, e }] : []));
    const paid = document.createElement("div");
    paid.className = "paid";
    paid.dataset.paid = "";
    const paidShort = make("p", "lead"); // 시장에서는 물건을 밀어내지 않게 한 줄로 줄인다
    paidShort.dataset.paid = "";
    /** 이번에 받은 돈: 삯과 돈으로 받은 덤, 투자한 항구의 몫. */
    const paidSum = (done: PaidJob[], share: number): number => done.reduce((sum, d) => sum + d.pay + (d.e.got?.money ?? 0), share);
    const paidFor = (count: number, share: number, { T }: Copy): string => {
      const P = T.port;
      if (count === 0) return share > 0 ? P.invest.cheer : "";
      const fanfare = P.fanfare(count);
      return share > 0 ? T.list([fanfare, P.invest.cheer]) : fanfare;
    };
    // ── 갑판장이 알리는 선장의 일: 채운 걸음, 이룬 꿈과 은퇴하기 ──
    const news = make("div", "news lead"), newsText = make("p"), newsBtn = actButton("openRetire", () => env.open("retire"));
    let told = false;
    newsBtn.className = "small";
    news.dataset.news = "";
    news.append(newsText, newsBtn);
    const showPaid = (): void => { news.hidden = !told || tab !== "market"; paid.hidden = paidSig === "" || tab !== "pier"; paidShort.hidden = paidSig === "" || tab !== "market"; };
    function updatePaid(v: View, relabel: boolean): void {
      const done = doneJobs(v), share = v.port?.share ?? 0;
      const sig = done.length === 0 && share === 0 ? "" : JSON.stringify([done, share]);
      if (sig === paidSig && (!relabel || sig === "")) return;
      const copy = env.copy, { cat, LINES } = copy, P = copy.T.port;
      paidSig = sig;
      showPaid();
      paidShort.textContent = P.receipt(paidFor(done.length, share, copy), paidSum(done, share));
      const head = document.createElement("h3");
      head.textContent = P.paidHead;
      paid.replaceChildren(...(done.length === 0 ? [] : [head]));
      for (const { pay: won, e } of [...done].reverse()) {
        const item = document.createElement("div");
        item.className = "item";
        const say = document.createElement("p");
        say.textContent = e.text === "errand" ? LINES.errandThanks : cat.jobs.find((j) => j.id === e.text)?.thanks ?? "";
        const facts = document.createElement("p");
        facts.className = "facts";
        const pay = document.createElement("b");
        pay.textContent = P.paid(won);
        facts.append(pay);
        const extra = giftLine(copy, e.got);
        if (extra !== null) {
          const gift = document.createElement("b");
          gift.textContent = extra;
          facts.append(gift);
        }
        item.append(say, facts);
        paid.append(item);
      }
      if (share > 0) {
        const item = make("div", "item"), facts = make("p", "facts");
        item.dataset.share = "";
        facts.append(make("b", "", P.invest.share(share)));
        item.append(make("p", "", LINES.dividend), facts);
        paid.append(item);
      }
    }

    const tabs: Record<TabName, Tab> = {
      market: marketTab(env, shelf),
      pub: pubTab(env, stories),
      pier: pierTab(env),
      yard: yardTab(env, (v) => came !== null && came.stay === stayOf(v) && v.grade > came.grade),
      depart: departTab(env),
    };
    /** 묻던 것을 푼다. */
    const leave = (): void => { for (const t of Object.values(tabs)) t.leave?.(); };
    function selectTab(name: TabName): void {
      leave(); // 열려 있는 칸의 단추를 다시 눌러도 그만두기 확인이 풀린다
      for (const [key, { btn }] of tabBtns) btn.setAttribute("aria-pressed", String(key === name));
      for (const key of TAB_NAMES) tabs[key].el.hidden = key !== name;
      if (name !== tab) body.scrollTop = 0; // 앞 칸에서 내려간 만큼 내려가 있지 않게
      tab = name;
      if (lastV !== null) kept = { stay: stayOf(lastV), tab };
      showPaid();
    }

    // 칸을 본문에 넣고 시장으로 시작한다.
    body.append(news, paid, paidShort, tabs.market.el, tabs.pub.el, tabs.pier.el, tabs.yard.el, tabs.depart.el);
    selectTab("market");

    let revision = -1;
    function refresh(): void {
      const { T, short } = env.copy;
      const P = T.port;
      hud.labels([T.tag.gold, P.hold]);
      nav.setAttribute("aria-label", P.tabsName);
      for (const [name, { label, full }] of tabBtns) {
        const complete = P.tabs[name], brief = short.get(`ui/port/tabs/${name}`) ?? complete;
        label.textContent = brief;
        const shortened = complete !== brief;
        if (shortened) label.setAttribute("aria-hidden", "true");
        else label.removeAttribute("aria-hidden");
        full.textContent = shortened ? complete : "";
      }
      newsBtn.textContent = T.captain.retire;
      rollMoney.refresh();
      for (const { write } of cheers.values()) write();
    }

    function update(v: View, online: boolean): void {
      const port = v.port;
      // 항구 자료가 없는 화면이면 아무것도 바꾸지 않는다.
      if (port === null) return;
      const copy = env.copy, { T, FACTION_TEXT } = copy, P = T.port;
      const relabel = revision !== env.copyRevision;
      if (relabel) { revision = env.copyRevision; refresh(); }
      const first = lastV === null, reship = lastV !== null && lastV.ship !== v.ship;
      const owner = port.owner?.id ?? null;
      if (owner !== null && (owner !== flagOf || relabel)) flagName.textContent = `${FACTION_TEXT[owner].name} `;
      if (owner !== flagOf) {
        flagOf = owner;
        ownerFlag.hidden = owner === null;
        ownerFlag.replaceChildren(...(owner === null ? [] : [icon(owner), flagName]));
      }
      if (came === null || came.stay !== stayOf(v) || v.grade < came.grade) { came = { stay: stayOf(v), grade: v.grade }; cheered = false; }
      const grown = v.grade > came.grade && !cheered;
      lastV = v;
      if (first && kept !== null && kept.stay === stayOf(v)) selectTab(kept.tab);
      const bond = bondOf(v, port.id);
      berth = { id: port.id, bond, step: v.invested[port.id] ?? 0, ship: lookOf(v) };
      hud.title(portName(v, copy, port.id), P.bond[bond - 1]);
      hold.textContent = P.of(v.cells.used, v.cells.max);
      rollMoney(v.money);
      updatePaid(v, relabel);
      const tell = captainNews(v, copy);
      told = tell !== null;
      if (newsText.textContent !== (tell?.text ?? "")) newsText.textContent = tell?.text ?? "";
      newsBtn.hidden = tell?.retire !== true;
      newsBtn.disabled = !online;
      showPaid();
      tabs.market.update(v, port, online);
      tabs.pub.update(v, port, online);
      tabs.pier.update(v, port, online);
      markOf(tabBtns.get("pier")!.btn, jobsAt(v, port.id).some((r) => r.state.k === "hand") ? T.jobs.alert : null); // 시장에서 곧장 떠나도 건넬 것을 놓치지 않게
      tabs.yard.update(v, port, online);
      tabs.depart.update(v, port, online);
      if (reship) { // 배를 바꿨다. 부두의 새 배가 보이게 맨 위로 간다
        body.scrollTop = 0;
        const ship = v.ship;
        celebrate((copy) => [copy.SHIP_TEXT[ship].name, ""]);
      }
      if (grown) { // 방금 큰 배를 샀다. 한 번만 축하한다.
        cheered = true;
        // 맨 위에서 새 배와 다음 갈 곳을 보인다
        selectTab("yard");
        body.scrollTop = 0;
        celebrate((copy) => [copy.T.port.newShip, ""]);
      }
    }

    /** 그림 위에 잠깐 크게 보인다. 누르는 것은 막지 않는다. 같은 내용이 아래 글에도 있다. */
    const cheers = new Map<HTMLElement, { write(): void; timer: ReturnType<typeof setTimeout> }>();
    function celebrate(text: (copy: Copy) => [big: string, small: string]): void {
      const box = make("div", "fanfare"), title = make("b"), note = make("span");
      const write = (): void => {
        const [big, small] = text(env.copy);
        title.textContent = big;
        note.textContent = small;
        box.classList.toggle("words", small === "");
      };
      box.setAttribute("aria-hidden", "true");
      box.append(title, note);
      write();
      el.append(box);
      cheers.set(box, { write, timer: setTimeout(() => { cheers.delete(box); box.remove(); }, CHEER_MS) });
    }
    /** 바다에서 막 들어왔다. 이번에 받은 돈을 보인다. */
    function arrived(): void {
      const done = lastV === null ? [] : doneJobs(lastV), share = lastV?.port?.share ?? 0;
      if (done.length > 0 || share > 0) {
        const sum = paidSum(done, share), count = done.length;
        celebrate((copy) => [copy.T.port.got(sum), paidFor(count, share, copy)]);
      }
    }

    return { el, update, picture: () => berth, arrived, leave, destroy: () => {
      for (const { timer } of cheers.values()) clearTimeout(timer);
      cheers.clear();
      stop();
    } };
  };
}
