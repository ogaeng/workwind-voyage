import type { RuleCatalog } from "../content/types";
import type { FoeId, Game, Gift, GoodId, Got, Job, LogEntry, PortId } from "../schema";
import { addLog } from "./bond";
import { heardable } from "./clue";
import { moodUp, tripOf } from "./crew";
import { giftGot, giveGift } from "./events";
import { FAR_GOODS, FOES, FOG_GOODS, GOODS, NEAR_GOODS, OFF_GOODS, RULES } from "./rules";
import { addRep, ownerAt, standingAt } from "./rep";
import { goodOpen, reach, regionOf, regionOpen } from "./sea";
import { capacity, usedCells } from "./ship";
import { isWanted } from "./wanted";

/** 실제로 받을 삯. 현상금은 항해 재주 bounty를, 나르기·태워주기·찾아오기는 pay를 곱해 반올림한다. 심부름은 그대로. */
export function payOf(g: Pick<Game, "crew">, job: Job): number {
  if (job.kind === "errand") return job.pay;
  if (job.kind === "hunt") return Math.round(job.pay * tripOf(g, "bounty"));
  return Math.round(job.pay * tripOf(g, "pay"));
}

/** 마친 의뢰를 일지에 적는다. pay는 실제로 준 삯. */
function appendLog(g: Game, job: Job, pay: number, got: Got | null, now: number): Game {
  const entry: LogEntry = { k: "job", text: job.text, to: job.to, pay, ...(got === null ? {} : { got }), n: g.arrivals, at: now };
  return addLog(g, entry);
}

/** 의뢰가 나온 항해. fillOffers가 지은 ID("항구-항해-번호")에 들어 있다. 다른 꼴이면 null. */
export const bornAt = (id: string): number | null => {
  const m = /-(\d+)-\d+$/.exec(id);
  return m === null ? null : Number(m[1]);
};

/** 항구의 부탁을 RULES.offersPerPort개까지 채운다. 목적지는 지금 등급으로 갈 수 있는 해역의 항구만. 여덟 항해(offerStay)가 지나도록 아무도 안 맡은 것은 새것으로 바꾼다. 바꿀 것 없이 찼거나 부탁 글이 없으면 받은 g를 그대로 돌려준다. */
export function fillOffers(g: Game, port: PortId, cat: RuleCatalog, r: () => number): Game {
  const all = g.offers[port] ?? [];
  const seaPort = g.sea.ports.find((p) => p.id === port);
  // 글은 가까운 항구면 해역 없는 것만, 안개 항구면 해역 없는 것과 안개의 것, 먼 항구면 해역 없는 것과 먼 바다의 것, 지도 밖의 항구면 해역 없는 것과 지도 밖의 것.
  // 사냥(hunt) 글은 가까운 항구도 지도 밖의 항구도 아니고 등급 2 이상이며 맡은 사냥이 없으면, 그 항구와 같은 해역의 것만. 판에는 하나만 오른다.
  const here = seaPort?.region ?? "near";
  const fogPort = seaPort?.region === "fog";
  const farPort = seaPort?.region === "far";
  const offPort = seaPort?.region === "off";
  const huntOk = here !== "near" && !offPort && g.grade >= 2 && !g.jobs.some((j) => j.kind === "hunt");
  // 한쪽 편을 드는 글은 그 세력이 맡은 항구에서만 후보가 된다.
  const owner = ownerAt(g, port);
  // 꿈이 붙이는 수배(only)는 여기서 뽑지 않는다. 판에 붙이는 것은 wanted.ts다.
  const texts0 = cat.jobs.filter((t) => t.only === undefined && (t.kind === "hunt" ? huntOk && t.region === here : here === "near" ? t.region === undefined : t.region === undefined || t.region === here) && (t.side === undefined || owner === t.side.up));
  const existing = all.filter((j) => g.arrivals - (bornAt(j.id) ?? g.arrivals) < RULES.offerStay);
  if (existing.length >= RULES.offersPerPort || texts0.length === 0) return g;

  const near = reach(g, port);
  const specials: GoodId[] = seaPort ? [...seaPort.specials] : [];
  const goodIds: readonly GoodId[] = NEAR_GOODS;
  const fogIds: readonly GoodId[] = FOG_GOODS, offIds: readonly GoodId[] = OFF_GOODS;
  const allIds: readonly GoodId[] = Object.keys(GOODS) as GoodId[];
  const others = g.sea.ports.filter((p) => p.id !== port && regionOpen(g, p.region)).map((p) => p.id);
  const samePorts = g.sea.ports.filter((p) => p.region === here && p.id !== port).map((p) => p.id);

  // 어느 항구에든 나와 있거나, 맡았거나, 얼마 전에 마친 글은 피한다. ID는 이 항구와 맡은 것만 본다.
  const lately = g.log.flatMap((e) => (e.k === "job" && e.text !== "errand" ? [e.text] : [])).slice(-RULES.jobRest);
  const usedTexts = new Set<string>([...Object.values(g.offers).flat().map((j) => j.text), ...g.jobs.map((j) => j.text), ...lately]);
  const usedIds = new Set<string>([...existing.map((j) => j.id), ...g.jobs.map((j) => j.id)]);

  const offers = [...existing];
  let seq = 0;
  for (let i = existing.length; i < RULES.offersPerPort; i++) {
    // 사냥은 판에 하나만: 이미 오른 것이 있으면 사냥 글을 뺀다.
    const pool0 = huntOk && !offers.some((j) => j.kind === "hunt") ? texts0 : texts0.filter((t) => t.kind !== "hunt");
    // 글은 고르게. 쓰인 것을 뺀 것이 없으면 전체에서 고른다.
    const fresh = pool0.filter((t) => !usedTexts.has(t.id));
    const texts = fresh.length > 0 ? fresh : pool0;
    const text = texts[Math.floor(r() * texts.length)];
    usedTexts.add(text.id);

    while (usedIds.has(`${port}-${g.arrivals}-${seq}`)) seq += 1;
    const id = `${port}-${g.arrivals}-${seq}`;
    usedIds.add(id);
    seq += 1;

    let job: Job;
    if (text.kind === "hunt" && text.foe !== undefined) {
      // 목적지는 이 항구가 아닌 같은 해역의 항구. 삯은 상대를 따른다. 덤은 뽑지 않는다.
      const to = samePorts[Math.floor(r() * samePorts.length)];
      job = { id, text: text.id, kind: "hunt", from: port, to, foe: text.foe, good: null, count: 0, cells: 0, pay: FOES[text.foe].bounty, gift: null };
    } else if (text.kind === "fetch") {
      // 가까운 바다는 이 항구의 특산이 아닌 여섯에서, 안개·먼·지도 밖의 항구는 이 항구가 다루지 않고 지금 등급으로 갈 수 있는 물건에서 고른다. 비싼 물건을 그 자리에서 사서 건네지 못하게 한다. 지도 밖의 물건은 어디서도 찾지 않는다: 값이 커서 삯이 배 한 척 값을 넘는다.
      const away = fogPort || farPort || offPort ? allIds.filter((gd) => !seaPort.deals.includes(gd) && !offIds.includes(gd) && goodOpen(g, gd)) : [];
      const pool = away.length > 0 ? away : (fogPort || farPort || offPort ? allIds : goodIds).filter((gd) => !specials.includes(gd));
      const good = pool[Math.floor(r() * pool.length)];
      const count = RULES.job.cells[Math.floor(r() * RULES.job.cells.length)];
      // 먼 항구와 지도 밖 항구의 삯에는 먼 바다의 배수 seaRate를 더 곱해 한 번에 반올림한다.
      const sea = farPort || offPort ? RULES.job.seaRate : 1;
      job = { id, text: text.id, kind: "fetch", from: port, to: port, foe: null, good, count, cells: 0, pay: Math.round(GOODS[good] * count * RULES.job.fetchRate * sea), gift: null };
    } else {
      const to = others[Math.floor(r() * others.length)];
      const cells = text.kind === "carry" ? RULES.job.cells[Math.floor(r() * RULES.job.cells.length)] : 1;
      const base = text.kind === "carry" ? RULES.job.carryBase + RULES.job.carryPerCell * cells : RULES.job.ridePay;
      // 안개를 지나는 길이면 fogRate를, 먼 바다를 지나는 길이면 대신 seaRate를, 지도 밖을 지나는 길이면 대신 offRate를 곱한다.
      const way = regionOf(g.sea, port, to);
      const far = near.includes(to) ? 1 : RULES.job.farRate, rate = way === "off" ? RULES.job.offRate : way === "far" ? RULES.job.seaRate : way === "fog" ? RULES.job.fogRate : 1;
      const pay = Math.round(base * far * rate);
      job = { id, text: text.id, kind: text.kind, foe: null, from: port, to, good: null, count: 0, cells, pay, gift: null };
    }
    // 한쪽 편을 드는 의뢰는 삯이 세다.
    if (text.side !== undefined) {
      job.side = text.side;
      job.pay = Math.round(job.pay * RULES.sideRate);
    }
    // 덤은 돈과 물건 반반. 부품은 없다. 사냥은 덤이 없다. 먼 항구에서는 반은 섬 이야기(들을 이야기가 없으면 돈 m), 반은 안개 해역의 물건. 지도 밖의 항구에서는 반은 돈 m, 반은 먼 바다의 물건.
    if (job.kind !== "hunt" && r() < RULES.job.giftChance) {
      const half = r() < 0.5;
      const giftIds: readonly GoodId[] = offPort ? FAR_GOODS : goodIds;
      const gift: Gift = farPort
        ? (half ? (heardable(g).length > 0 ? { kind: "clue" } : { kind: "money", size: "m" }) : { kind: "goods", good: fogIds[Math.floor(r() * fogIds.length)], size: "m" })
        : (half ? { kind: "money", size: "m" } : { kind: "goods", good: giftIds[Math.floor(r() * giftIds.length)], size: "m" });
      job.gift = gift;
    }
    offers.push(job);
  }
  return { ...g, offers: { ...g.offers, [port]: offers } };
}

/** 지금 받을 수 있는 심부름. 정박 중이고, 이번 정박에서 받지 않았고, 심부름이 없고, 창고 짐이 모두 0이며, 남은 칸이 RULES.errand.cells 이상일 때만 있다. 맡은 일이 있어도 상관없다. */
export function errandOf(g: Game): Job | null {
  if (g.place.at !== "port" || g.place.errandTaken || g.errand !== null) return null;
  for (const n of Object.values(g.goods)) if (n > 0) return null;
  if (capacity(g) - usedCells(g) < RULES.errand.cells) return null;
  const port = g.place.port;
  // 삯이 적은 일이라 같은 해역의 이웃에게 먼저 간다.
  const near = reach(g, port), home = regionOf(g.sea, port);
  return {
    id: `${port}-${g.arrivals}-errand`,
    text: "errand",
    kind: "errand",
    foe: null,
    from: port,
    to: near.find((id) => regionOf(g.sea, id) === home) ?? near[0],
    good: null,
    count: 0,
    cells: RULES.errand.cells,
    pay: RULES.errand.pay,
    gift: null,
  };
}

/** 부탁을 맡는다. 정박한 항구의 offers에서 jobs 뒤로 옮긴다. 적대인 세력의 항구에서는 받을 수 없고, 수배는 자격이 있어야 받는다. */
export function acceptJob(g: Game, id: string): Game {
  if (g.place.at !== "port") return g;
  const port = g.place.port;
  // 적대면 부탁을 맡을 수 없다. 심부름은 언제나 된다.
  if (standingAt(g, port) === "hostile") return g;
  const offers = g.offers[port] ?? [];
  const job = offers.find((j) => j.id === id);
  if (!job || g.jobs.length >= RULES.jobsMax || capacity(g) - usedCells(g) < job.cells) return g;
  // 사냥은 한 번에 하나: 이미 맡은 사냥이 있으면 다른 사냥은 맡을 수 없다.
  if (job.kind === "hunt" && g.jobs.some((j) => j.kind === "hunt")) return g;
  // 수배는 자격을 다시 본다: 붉은 돛의 꿈을 좇고, 붉은 돛을 이겼고, 그 선장은 아직 못 이겼다.
  if (isWanted(job.foe) && (g.captain.dream !== "fleet" || !g.beaten.includes("red") || g.beaten.includes(job.foe!))) return g;
  return {
    ...g,
    offers: { ...g.offers, [port]: offers.filter((j) => j.id !== id) },
    jobs: [...g.jobs, job],
  };
}

/** 심부름을 맡는다. 맡고 나서도 창고에 칸이 있으면 보급을 함께 받는다. 실제로 준 만큼을 place.errandSupply에 적는다. */
export function takeErrand(g: Game): Game {
  if (g.place.at !== "port") return g;
  const errand = errandOf(g);
  if (errand === null) return g;
  const held: Game = { ...g, errand };
  const given = Math.max(0, Math.min(RULES.errand.supply, capacity(held) - usedCells(held)));
  return { ...held, supply: g.supply + given, place: { ...g.place, errandTaken: true, errandSupply: given } };
}

/** 맡은 일을 그만둔다. 돈은 돌려받지 못한다. 바다에서도 된다. errandTaken은 되돌리지 않는다.
 *  심부름을 받은 그 정박에서 그만두면 실제로 받은 보급만 돌려준다. 지급 기록이 없는 옛 심부름은 차감하지 않는다. 떠난 뒤에는 그대로 둔다. */
export function abandonJob(g: Game, id: string): Game {
  const inJobs = g.jobs.some((j) => j.id === id);
  const isErrand = g.errand !== null && g.errand.id === id;
  if (!inJobs && !isErrand) return g;
  const given = isErrand && g.place.at === "port" && g.place.errandTaken && g.errand?.from === g.place.port ? g.place.errandSupply ?? 0 : 0;
  return {
    ...g,
    jobs: inJobs ? g.jobs.filter((j) => j.id !== id) : g.jobs,
    errand: isErrand ? null : g.errand,
    supply: g.supply - Math.min(given, g.supply),
  };
}

/** 삯을 준 뒤의 덤과 기록. 덤의 돈은 맡긴 항구의 해역 배수(rich)를 받는다. */
function finish(g: Game, job: Job, pay: number, now: number): Game {
  if (job.gift === null) return appendLog(g, job, pay, null, now);
  const next = giveGift(g, job.gift, RULES.region[regionOf(g.sea, job.from)].rich);
  return appendLog(next, job, pay, giftGot(g, next, job.gift), now);
}

/** 마친 의뢰가 평판을 움직인다. 한쪽 편을 드는 의뢰는 위와 아래 세력이, 아니면 맡긴 항구의 주인이 움직인다. */
function repAfter(g: Game, job: Job, now: number): Game {
  if (job.side !== undefined) return addRep(g, { [job.side.up]: RULES.rep.sideUp, [job.side.down]: RULES.rep.sideDown }, now);
  const owner = ownerAt(g, job.from);
  if (owner === null) return g;
  return addRep(g, { [owner]: job.kind === "errand" ? RULES.rep.errand : job.kind === "hunt" ? RULES.rep.hunt : RULES.rep.job }, now);
}

/** 찾아오기 부탁을 부탁한 항구에서 짐을 내고 삯과 덤을 받는다. */
export function handIn(g: Game, id: string, now: number): Game {
  if (g.place.at !== "port") return g;
  const job = g.jobs.find((j) => j.id === id);
  if (!job || job.kind !== "fetch" || g.place.port !== job.to) return g;
  const have = job.good === null ? 0 : g.goods[job.good] ?? 0;
  if (have < job.count) return g;
  // 짐을 뺀다. 0이 되면 키를 지운다.
  const goods = { ...g.goods };
  if (job.good !== null) {
    const rest = have - job.count;
    if (rest === 0) delete goods[job.good];
    else goods[job.good] = rest;
  }
  const pay = payOf(g, job);
  const next: Game = { ...g, goods, jobs: g.jobs.filter((j) => j.id !== id), money: g.money + pay };
  return repAfter(moodUp(finish(next, job, pay, now)), job, now);
}

/** 이긴 상대의 현상금 의뢰를 끝낸다: 빼고 삯을 주고 일지에 남긴다. 끝낼 의뢰가 없으면 받은 g. */
export function settleHunt(g: Game, foe: FoeId, now: number): Game {
  const done = g.jobs.filter((j) => j.kind === "hunt" && j.foe === foe);
  if (done.length === 0) return g;
  const ids = new Set(done.map((j) => j.id));
  let next: Game = { ...g, jobs: g.jobs.filter((j) => !ids.has(j.id)) };
  for (const job of done) {
    const pay = payOf(g, job);
    next = repAfter(moodUp(finish({ ...next, money: next.money + pay }, job, pay, now)), job, now);
  }
  return next;
}

/** 항구에 들어오면 거기로 가던 나르기·태워주기와 심부름이 저절로 끝난다. g.place는 보지 않는다. 찾아오기는 handIn으로 따로 끝낸다. 사냥은 도착해도 끝나지 않는다. 의뢰를 마치면 사기가 오르고(심부름은 빼고) 삯은 항해 재주 pay를 받는다. */
export function settle(g: Game, port: PortId, now: number): Game {
  const done = g.jobs.filter((j) => j.to === port && (j.kind === "carry" || j.kind === "ride"));
  const errand = g.errand !== null && g.errand.to === port ? g.errand : null;
  if (done.length === 0 && errand === null) return g;

  // 끝나는 것을 먼저 다 빼서 칸을 비운다(덤이 들어갈 자리를 만든다).
  const doneIds = new Set(done.map((j) => j.id));
  let next: Game = {
    ...g,
    jobs: g.jobs.filter((j) => !doneIds.has(j.id)),
    errand: errand === null ? g.errand : null,
  };

  // 맡은 순서대로(심부름은 맨 뒤) 삯과 덤을 주고 일지에 남긴다. 심부름 아닌 의뢰를 마치면 사기가 오른다.
  for (const job of errand === null ? done : [...done, errand]) {
    const pay = payOf(g, job);
    next = finish({ ...next, money: next.money + pay }, job, pay, now);
    if (job.kind !== "errand") next = moodUp(next);
    next = repAfter(next, job, now);
  }
  return next;
}
