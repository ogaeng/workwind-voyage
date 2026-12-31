import { alertsOf } from "../../shared/game/jobstate";
import { bestMemo, jobNeed } from "../../shared/game/hints";
import { CREW, PARTS, RULES, SHIPS } from "../../shared/game/rules";
import type { CrewId, GoodId, Job, View } from "../../shared/schema";
import type { Env, Scene } from "../app";
import { rememberPicture } from "../draw/screen";
import { icon } from "../draw/icons";
import { drawPart, drawable, frameOf, lookOf, rigged, shipOf } from "../draw/ship";
import { goodPic, hullBar, make, portName, syncRows, syncTitle, tabRow, titleRow, traitsOf } from "./bits";
import { mateCard, nameLine, togetherOf } from "./port/crew";

type Part = { el: HTMLElement; update(v: View): void };

/** 내 배: 창고, 선원, 배. 항구와 바다 어디서나 연다. 보기만 하고, 바꾸는 일은 주점과 조선소에서 한다. */
export function holdScene(): (env: Env) => Scene {
  return (env: Env): Scene => {
    const el = make("section", "scene"), panel = make("div", "panel"), body = make("div", "body");
    el.dataset.scene = "hold";
    const parts = { hold: holdPart(env), crew: crewPart(env), ship: shipPart(env) } as const;
    type Name = keyof typeof parts;
    let now: Name = "hold";
    const tabs = tabRow<Name>(env.copy.T.ship.tabs, env.copy.T.ship.tabsName, (name) => { now = name; body.scrollTop = 0; sync(); });
    function sync(): void {
      tabs.sync(now);
      for (const name of Object.keys(parts) as Name[]) parts[name].el.hidden = name !== now;
    }
    const title = titleRow(env, env.copy.T.ship.title);
    body.append(title, tabs.el, ...Object.values(parts).map((p) => p.el));
    panel.append(body);
    el.append(panel);
    sync();
    return {
      el,
      update(v) {
        const S = env.copy.T.ship, alerts = alertsOf(v);
        syncTitle(title, env, S.title);
        tabs.labels(S.tabs, S.tabsName);
        tabs.mark("crew", alerts.mates ? S.alert.crew : null);
        tabs.mark("ship", alerts.hull ? S.alert.hull : null);
        for (const p of Object.values(parts)) p.update(v);
      },
      destroy: () => {},
    };
  };
}

/** 창고: 칸마다 무엇이 실렸는지와, 물건마다 몇 개이고 어디서 비싼지. */
function holdPart(env: Env): Part {
  const el = make("div"), room = make("p", "dim"), crates = make("div", "crates"), host = make("div");
  crates.setAttribute("aria-hidden", "true"); // 같은 내용이 아래 글에 있다
  el.append(room, crates, host);

  /** 한 줄: 그림, 이름과 형편, 오른쪽에 수. */
  function row(pic: HTMLElement, name: string, notes: { text: string; cls?: string }[], n: string): HTMLElement {
    const item = make("div", "item stow"), mid = make("div", "mid");
    mid.append(make("span", "", name), ...notes.map((x) => make("span", x.cls ?? "dim", x.text)));
    item.append(pic, mid, make("b", "", n));
    return item;
  }
  const iconPic = (name: "keg" | "crate" | "flag"): HTMLElement => { const p = make("div", "pic"); p.append(icon(name, 30)); return p; };

  let sig = "", drawn = "", revision = -1;
  let pics: { update(have: number): void }[] = [];
  function update(v: View): void {
    const copy = env.copy, { T, GOOD_TEXT } = copy, H = T.hold, P = T.port;
    const goods = (Object.keys(GOOD_TEXT) as GoodId[]).filter((g) => (v.goods[g] ?? 0) > 0);
    const jobs: Job[] = [...v.jobs, ...(v.errand === null ? [] : [v.errand])].filter((j) => j.cells > 0);
    const free = Math.max(0, v.cells.max - v.cells.used);
    const names = jobs.map((j) => portName(v, copy, j.to));
    const next = JSON.stringify([v.goods, v.supply, v.cells, jobs.map((j) => [j.id, j.cells, j.pay]), goods.map((g) => jobNeed(v, g)), names, v.arrivals, v.port?.id]);
    if (next !== sig || revision !== env.copyRevision) {
      sig = next;
      revision = env.copyRevision;
      pics = [];
      room.textContent = H.room(v.cells.used, v.cells.max, free);
      host.replaceChildren(make("h3", "", H.goods));
      if (goods.length === 0) host.append(make("p", "dim", H.none));
      for (const good of goods) {
        const pic = goodPic(env, good), need = jobNeed(v, good), best = bestMemo(v, good);
        pics.push(pic);
        host.append(row(pic.el, GOOD_TEXT[good].name, [
          ...(need > 0 ? [{ text: P.need(need, v.goods[good] ?? 0), cls: "need" }] : []),
          { text: best === null ? H.unknown : P.seenAt(portName(v, copy, best.to), best.won, v.arrivals - best.n) },
        ], P.pieces(v.goods[good] ?? 0)));
      }
      if (jobs.length > 0) host.append(make("h3", "", H.jobs));
      jobs.forEach((j, i) => host.append(row(iconPic("flag"), H.to(names[i]), [{ text: j.kind === "errand" ? H.errand : P.pay(j.pay) }], H.cells(j.cells))));
      host.append(make("h3", "", P.supply), row(iconPic("keg"), P.supply, [], P.pieces(v.supply)));
    }
    for (const p of pics) p.update(0); // 그림은 나중에 올 수 있다
    // 칸: 물건, 맡은 짐, 보급품, 빈칸의 차례. 물건 그림이 모두 온 뒤에는 다시 그리지 않는다.
    const ready = goods.filter((g) => env.art(`good-${g}`) !== null).join();
    const art = JSON.stringify([v.goods, v.supply, jobs.map((j) => j.cells), free, ready]);
    if (drawn === art) return;
    drawn = art;
    const cell = (kind: string, child?: Node): HTMLElement => { const c = make("i"); if (kind !== "") c.dataset[kind] = ""; if (child !== undefined) c.append(child); return c; };
    crates.replaceChildren(
      ...goods.flatMap((g) => Array.from({ length: v.goods[g] ?? 0 }, () => {
        const art = env.art(`good-${g}`);
        if (art === null) return cell("", icon("crate"));
        const im = make("img");
        im.alt = ""; im.src = art.src;
        return cell("", im);
      })),
      ...jobs.flatMap((j) => Array.from({ length: j.cells }, () => cell("job", icon("flag")))),
      ...Array.from({ length: v.supply }, () => cell("", icon("keg"))),
      ...Array.from({ length: free }, () => cell("free")),
    );
  }
  return { el, update };
}

/** 선원: 지금 탄 사람의 얼굴과 사기와 재주. */
function crewPart(env: Env): Part {
  const el = make("div"), head = make("h3"), host = make("div"), low = make("p", "dim"), none = make("p", "dim");
  // 약속을 좇을 때만: 내린 선원이 어디서 기다리는지
  const ashore = make("div"), shoreHead = make("h3"), left = make("div", "ashore");
  ashore.append(shoreHead, left);
  el.append(head, host, low, none, ashore);
  const cards = new Map<string, ReturnType<typeof mateCard>>();
  return { el, update(v) {
    const copy = env.copy, { T } = copy, P = T.port, S = T.ship;
    const aboard = v.crew.filter((m) => m.aboard);
    low.textContent = S.crewLow;
    shoreHead.textContent = S.ashore;
    head.textContent = P.crew.ours(aboard.length);
    head.hidden = aboard.length === 0;
    none.hidden = aboard.length > 0;
    none.textContent = v.grade === 1 ? S.crewLater : S.crewNone;
    low.hidden = aboard.every((m) => m.mood > 0);
    syncRows(host, aboard.map((m) => {
      const key = `${m.id}|${m.tale}`; // 사연을 다 들으면 재주가 자란다
      let card = cards.get(key);
      if (card === undefined) cards.set(key, (card = mateCard(env, m.id, m.tale)));
      card.update(m, S.tales(m.tale, RULES.tale.at.length), togetherOf(v, m.id, copy));
      return card.row;
    }));
    const c = v.captain, max = RULES.dream.sailed, off = c.dream !== "promise" || c.me !== null ? [] : (Object.keys(CREW) as CrewId[]).filter((id) => !aboard.some((m) => m.id === id));
    ashore.hidden = off.length === 0;
    const rows = off.map((id) => {
      const s = c.sailed.find((x) => x.crew === id), item = make("div", "item stow"), mid = make("div", "mid"), who = nameLine(id, copy), n = Math.min(s?.n ?? 0, max);
      mid.append(who, make("span", "dim", s === undefined ? T.captain.unmet : s.port === null ? T.captain.lost : T.captain.waits(portName(v, copy, s.port))));
      item.dataset.ashore = id;
      item.append(mid, make("b", n >= max ? "up" : "", `${n >= max ? "✓ " : ""}${P.of(n, max)}`));
      return item;
    });
    if (left.textContent !== rows.map((r) => r.textContent).join("")) left.replaceChildren(...rows);
  } };
}

/** 배: 선체, 지금 배의 모습과 종류, 단 부품, 돛 색, 모인 순풍. */
function shipPart(env: Env): Part {
  const el = make("div"), hull = make("div", "item hull"), hullText = make("span"), bar = hullBar(), tail = make("p", "dim"), note = make("p", "dim");
  hull.append(hullText, bar.el);
  /** 그림 하나와 그 옆의 이름과 특징. 그림은 늦게 올 수 있어 올 때까지 숨긴다. */
  const row = (id: string) => {
    const item = make("div", "item kit"), look = make("div", "look"), canvas = make("canvas"), text = make("div", "mid"), head = make("p", "who"), label = make("span", "dim"), name = make("b");
    look.dataset.pic = id;
    look.hidden = true;
    canvas.setAttribute("aria-hidden", "true");
    look.append(canvas);
    head.append(label, name);
    text.append(head);
    item.append(look, text);
    let drawn = "", traits: HTMLElement | null = null;
    return { item, text,
      say(what: string, called: string, next: HTMLElement): void {
        if (label.textContent !== what) label.textContent = what;
        if (name.textContent !== called) name.textContent = called;
        if (traits?.textContent === next.textContent) return;
        traits?.remove();
        head.after((traits = next));
      },
      /** 모습(key)이 그대로면 다시 그리지 않는다. */
      show(key: string, draw: (c: HTMLCanvasElement) => boolean): void {
        if (key === drawn) return;
        const paint = () => {
          const ok = draw(canvas);
          look.hidden = !ok;
          drawn = ok ? key : "";
          return ok;
        };
        rememberPicture(canvas, paint);
      },
    };
  };
  const ship = row("ship"), slots = (["sail", "hold", "plate", "gun"] as const).map((slot) => ({ slot, ...row(slot) }));
  ship.item.classList.add("whole");
  // 돛 색은 돛 그림에 함께 보이므로 돛 칸에 적는다.
  const dye = make("p", "who"), dyeLabel = make("span", "dim"), dyeName = make("b");
  dye.append(dyeLabel, dyeName);
  slots[0].text.append(dye);
  el.append(hull, ship.item, ...slots.map((s) => s.item), tail, note);
  return { el, update(v) {
    const copy = env.copy, { T, DYE_TEXT, SHIP_TEXT, PART_TEXT } = copy, P = T.port, S = T.ship;
    note.textContent = S.note;
    dyeLabel.textContent = S.dye;
    hullText.textContent = P.hull(v.hull, RULES.hullMax);
    bar.update(v.hull);
    const min = Math.ceil(v.tailwindMs / 60_000);
    tail.hidden = min <= 0;
    tail.textContent = T.sea.tailwind(min);
    ship.say(S.kind, v.grade === 1 ? S.first : SHIP_TEXT[v.ship].name, traitsOf(SHIPS[v.ship], copy)); // 처음 배도 저장에는 plain이지만 그 이름은 첫 큰 배의 것이다
    dyeName.textContent = v.dyes.on === null ? P.dye.plain : (DYE_TEXT[v.dyes.on]?.name ?? P.dye.plain);
    // 그림이 늦게 오는 동안 대신 그린 모습(drawable)으로 견주어, 제 그림이 오면 다시 그린다.
    const look = drawable(env.art, lookOf(v)), frame = frameOf(look);
    ship.show(JSON.stringify(look), (c) => {
      const s = shipOf(env.art, look), g = c.getContext("2d");
      if (s === null || g === null || g.isContextLost?.()) return false;
      c.width = frame.w; c.height = frame.keel + 2;
      g.drawImage(rigged(s, look, 0, 1), 0, 0); // 바다에서 보는 그대로: 상한 자리와 깃발까지
      return true;
    });
    for (const { slot, say, show } of slots) {
      say(P.slot[slot], PART_TEXT[v.parts[slot]].name, traitsOf(PARTS[v.parts[slot]], copy));
      // 돛과 보강은 다 맞춘 배를 잘라 보이므로 함께 찍히는 다른 부품이 바뀌어도 다시 그린다.
      const seen = slot === "gun" ? [look.gun] : slot === "hold" ? [frame.name, look.hold] : [frame.name, look.sail, look.hold, look.plate, look.gun, look.dye, look.grade > 2];
      show(JSON.stringify(seen), (c) => drawPart(c, env.art, look, slot));
    }
  } };
}
