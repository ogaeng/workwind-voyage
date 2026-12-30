import type { RuleCatalog } from "../content/types";
import type { Cell, CrewId, Faction, Game, GoodId, PartId, PortId, Region, Sea, SeaPort, ShipId } from "../schema";
import { newCaptain } from "./captain";
import { hintsFor } from "./clue";
import { CREW, FAR_GOODS, FOG_GOODS, NEAR_GOODS, OFF_GOODS, PARTS, ROLES, RULES, SHIPS } from "./rules";
import { rng } from "./rng";

const fogIds: readonly GoodId[] = FOG_GOODS, farIds: readonly GoodId[] = FAR_GOODS, offIds: readonly GoodId[] = OFF_GOODS;

/** 원본을 고치지 않고 섞어 복사한다. */
function shuffle<T>(items: T[], rand: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** 항구의 주인과 손님과 배는 addPeople이 정한다. 그 전의 값. */
const NOBODY: Pick<SeaPort, "owner" | "crew" | "ships"> = { owner: "blue", crew: null, ships: [] };

/** 씨앗 하나로 가까운 바다를 만든다. 안개 해역은 addFog가 덧붙인다. 같은 인자면 같은 바다다. */
export function makeSea(seed: number, cat: RuleCatalog, codex: string[]): Sea {
  const rand = rng(seed);
  // 항구: 고르게 섞어 넷을 뽑는다. 섞인 순서가 sea.ports의 순서다.
  const texts = shuffle(cat.ports.filter((p) => p.region === undefined), rand).slice(0, 4);
  // 발견물: 도감에 없는 것을 먼저 넣고, 모자라면 있는 것으로 채운다.
  const disc = shuffle(cat.discoveries.filter((d) => d.region === undefined), rand);
  const picks = [
    ...disc.filter((d) => !codex.includes(d.id)),
    ...disc.filter((d) => codex.includes(d.id)),
  ].slice(0, RULES.goalFound);
  // 칸: 48칸 중 겹치지 않게 여덟. 앞의 넷은 항구, 뒤의 넷은 발견물.
  const cells = shuffle(
    Array.from({ length: 48 }, (_, i): [number, number] => [i % 8, Math.floor(i / 8)]),
    rand,
  ).slice(0, 4 + RULES.goalFound);

  const specials: [GoodId, GoodId][] = texts.map((t) => [...t.specials]);
  const ids = texts.map((t) => t.id);

  // wants: 자기 특산 빼고 넷 중 셋. 모든 특산이 다른 항구의 wants에 있어야 한다.
  const goods: readonly GoodId[] = NEAR_GOODS;
  let wants: [GoodId, GoodId, GoodId][] = [];
  for (let tries = 0; ; tries++) {
    if (tries >= 200) throw new Error("wants를 200번 안에 못 정했다");
    wants = specials.map((sp): [GoodId, GoodId, GoodId] => {
      const [a, b, c] = shuffle([...goods].filter((g) => !sp.includes(g)), rand);
      return [a, b, c];
    });
    const ok = specials.every((sp, i) => sp.every((g) => wants.some((w, j) => j !== i && w.includes(g))));
    if (ok) break;
  }

  // yard: 상점 부품 여섯 중 항구마다 셋. 넷이 합치면 여섯이 모두 있어야 한다.
  const shopParts = (Object.keys(PARTS) as PartId[]).filter((p) => PARTS[p].shop && (PARTS[p].slot === "sail" || PARTS[p].slot === "hold"));
  let yards: [PartId, PartId, PartId][] = [];
  for (let tries = 0; ; tries++) {
    if (tries >= 200) throw new Error("yard를 200번 안에 못 정했다");
    yards = ids.map((): [PartId, PartId, PartId] => {
      const [a, b, c] = shuffle(shopParts, rand);
      return [a, b, c];
    });
    if (new Set(yards.flat()).size === shopParts.length) break;
  }

  // 뱃길: 고리를 잇고, 대각선을 각각 반의 확률로 더한다. 겹치는 뱃길은 없다.
  const routes: [PortId, PortId][] = [
    [ids[0], ids[1]],
    [ids[1], ids[2]],
    [ids[2], ids[3]],
    [ids[3], ids[0]],
  ];
  if (rand() < 0.5) routes.push([ids[0], ids[2]]);
  if (rand() < 0.5) routes.push([ids[1], ids[3]]);

  return {
    ports: texts.map((t, i): SeaPort => ({
      id: t.id,
      region: "near",
      cell: cells[i],
      specials: [...t.specials],
      wants: wants[i],
      deals: [...NEAR_GOODS],
      yard: yards[i],
      ...NOBODY,
    })),
    routes,
    discoveries: picks.map((d, i) => ({ id: d.id, region: "near", cell: cells[4 + i] })),
    marks: [],
  };
}

/** 안개 해역을 덧붙인다. 안개 항구가 이미 있거나 후보가 모자라면 받은 sea. 같은 인자면 같은 바다다. */
export function addFog(sea: Sea, seed: number, cat: RuleCatalog, codex: string[]): Sea {
  if (sea.ports.some((p) => p.region === "fog")) return sea;
  const fogTexts = cat.ports.filter((p) => p.region === "fog");
  const fogDiscs = cat.discoveries.filter((d) => d.region === "fog");
  if (fogTexts.length < 4 || fogDiscs.length < 6) return sea;
  const rand = rng(seed ^ 0x5f0a11);

  // 항구: 고르게 섞어 넷을 뽑는다. 넷의 특산을 합치면 안개 물건 넷이 모두 있어야 한다.
  let texts: RuleCatalog["ports"] = [];
  for (let tries = 0; ; tries++) {
    if (tries >= 200) throw new Error("안개 항구를 200번 안에 못 정했다");
    texts = shuffle(fogTexts, rand).slice(0, 4);
    const covered = new Set(texts.flatMap((t) => t.specials));
    if (FOG_GOODS.every((g) => covered.has(g))) break;
  }
  // 발견물: 도감에 없는 것을 먼저 넣고, 모자라면 있는 것으로 채운다.
  const disc = shuffle(fogDiscs, rand);
  const picks = [
    ...disc.filter((d) => !codex.includes(d.id)),
    ...disc.filter((d) => codex.includes(d.id)),
  ].slice(0, RULES.fogFound);
  // 칸: 48칸 중 겹치지 않게 열. 앞의 넷은 항구, 뒤의 여섯은 발견물.
  const cells = shuffle(
    Array.from({ length: 48 }, (_, i): [number, number] => [i % 8, Math.floor(i / 8)]),
    rand,
  ).slice(0, 4 + RULES.fogFound);

  const specials: [GoodId, GoodId][] = texts.map((t) => [...t.specials]);
  const ids = texts.map((t) => t.id);

  // wants: 자기 특산 빼고 셋. 적어도 하나는 가까운 바다의 것이어야 하고, 안개 물건 넷이 저마다 어느 항구의 wants에 있어야 한다.
  const goods: readonly GoodId[] = [...NEAR_GOODS, ...FOG_GOODS];
  let wants: [GoodId, GoodId, GoodId][] = [];
  for (let tries = 0; ; tries++) {
    if (tries >= 200) throw new Error("wants를 200번 안에 못 정했다");
    wants = specials.map((sp): [GoodId, GoodId, GoodId] => {
      const [a, b, c] = shuffle(goods.filter((g) => !sp.includes(g)), rand);
      return [a, b, c];
    });
    const ok = wants.every((w) => w.some((g) => !fogIds.includes(g))) && FOG_GOODS.every((g) => wants.some((w) => w.includes(g)));
    if (ok) break;
  }

  // deals: 여덟. 특산 둘, 찾는 것 셋, 나머지 물건에서 겹치지 않게 셋.
  const deals: GoodId[][] = specials.map((sp, i): GoodId[] => {
    const rest = shuffle(goods.filter((g) => !sp.includes(g) && !wants[i].includes(g)), rand).slice(0, 3);
    return [...sp, ...wants[i], ...rest];
  });

  // yard: 조선소 부품 여섯 중 항구마다 셋. 넷이 합치면 여섯이 모두 있어야 한다.
  const shopParts = (Object.keys(PARTS) as PartId[]).filter((p) => PARTS[p].shop && (PARTS[p].slot === "plate" || PARTS[p].slot === "gun"));
  let yards: [PartId, PartId, PartId][] = [];
  for (let tries = 0; ; tries++) {
    if (tries >= 200) throw new Error("yard를 200번 안에 못 정했다");
    yards = ids.map((): [PartId, PartId, PartId] => {
      const [a, b, c] = shuffle(shopParts, rand);
      return [a, b, c];
    });
    if (new Set(yards.flat()).size === shopParts.length) break;
  }

  // 뱃길: 안개 항구 넷을 고리로 잇고 대각선을 각각 반의 확률로 더한다. 그리고 다리 둘: 서로 다른 가까운 항구 둘과 서로 다른 안개 항구 둘을 하나씩 잇는다.
  const routes: [PortId, PortId][] = [
    [ids[0], ids[1]],
    [ids[1], ids[2]],
    [ids[2], ids[3]],
    [ids[3], ids[0]],
  ];
  if (rand() < 0.5) routes.push([ids[0], ids[2]]);
  if (rand() < 0.5) routes.push([ids[1], ids[3]]);
  const nearIds = shuffle(sea.ports.map((p) => p.id), rand).slice(0, 2);
  const bridgeIds = shuffle(ids, rand).slice(0, 2);
  routes.push([nearIds[0], bridgeIds[0]]);
  routes.push([nearIds[1], bridgeIds[1]]);

  // 가까운 항구: 안개 물건을 섞어 하나씩 준다. wants와 deals의 맨 뒤에 붙인다.
  const fogGoods = shuffle([...FOG_GOODS], rand);
  const ports: SeaPort[] = sea.ports.map((p, i): SeaPort => {
    const good = fogGoods[i % 4];
    return { ...p, wants: [...p.wants, good], deals: [...p.deals, good] };
  });
  const fog: SeaPort[] = texts.map((t, i): SeaPort => ({
    id: t.id,
    region: "fog",
    cell: cells[i],
    specials: [...t.specials],
    wants: wants[i],
    deals: deals[i],
    yard: yards[i],
    ...NOBODY,
  }));

  return {
    ...sea,
    ports: [...ports, ...fog],
    routes: [...sea.routes, ...routes],
    discoveries: [...sea.discoveries, ...picks.map((d, i) => ({ id: d.id, region: "fog" as const, cell: cells[4 + i] }))],
  };
}

/** 먼 바다를 덧붙인다. 안개 해역이 없거나, 먼 항구가 이미 있거나, 후보가 모자라면 받은 sea. 앞의 두 해역에서 달라지는 것은 안개 항구가 먼 바다의 물건 하나씩을 더 찾는 것뿐이다. 같은 인자면 같은 바다다. */
export function addFar(sea: Sea, seed: number, cat: RuleCatalog, codex: string[]): Sea {
  if (!sea.ports.some((p) => p.region === "fog")) return sea;
  if (sea.ports.some((p) => p.region === "far")) return sea;
  const farTexts = cat.ports.filter((p) => p.region === "far");
  const farDiscs = cat.discoveries.filter((d) => d.region === "far");
  if (farTexts.length < 4 || farDiscs.length < RULES.farFound) return sea;
  const rand = rng(seed ^ 0x7a3fa5);

  // 항구: 고르게 섞어 넷을 뽑는다. 넷의 특산을 합치면 먼 물건 넷이 모두 있어야 한다.
  let texts: RuleCatalog["ports"] = [];
  for (let tries = 0; ; tries++) {
    if (tries >= 200) throw new Error("먼 항구를 200번 안에 못 정했다");
    texts = shuffle(farTexts, rand).slice(0, 4);
    const covered = new Set(texts.flatMap((t) => t.specials));
    if (FAR_GOODS.every((g) => covered.has(g))) break;
  }
  // 발견물: 도감에 없는 것을 먼저 넣고, 모자라면 있는 것으로 채운다.
  const disc = shuffle(farDiscs, rand);
  const picks = [
    ...disc.filter((d) => !codex.includes(d.id)),
    ...disc.filter((d) => codex.includes(d.id)),
  ].slice(0, RULES.farFound);
  // 칸: 48칸 중 겹치지 않게 열. 앞의 넷은 항구, 뒤의 여섯은 섬. 항구끼리는 맞닿지 않고 한 줄에 둘까지다(섬 찾기 해도에 이름을 적을 자리).
  const all = shuffle(Array.from({ length: 48 }, (_, i): [number, number] => [i % 8, Math.floor(i / 8)]), rand), docks: [number, number][] = [];
  for (const c of all) if (docks.length < 4 && docks.every((d) => Math.max(Math.abs(d[0] - c[0]), Math.abs(d[1] - c[1])) > 1) && docks.filter((d) => d[1] === c[1]).length < 2) docks.push(c);
  const cells = [...docks, ...all.filter((c) => !docks.includes(c))].slice(0, 4 + RULES.farFound);

  const specials: [GoodId, GoodId][] = texts.map((t) => [...t.specials]);
  const ids = texts.map((t) => t.id);

  // wants: 자기 특산 빼고 셋. 적어도 하나는 안개 물건이고, 먼 물건 넷이 저마다 어느 항구의 wants에 있어야 한다.
  const goods: readonly GoodId[] = [...FOG_GOODS, ...FAR_GOODS];
  let wants: [GoodId, GoodId, GoodId][] = [];
  for (let tries = 0; ; tries++) {
    if (tries >= 200) throw new Error("wants를 200번 안에 못 정했다");
    wants = specials.map((sp): [GoodId, GoodId, GoodId] => {
      const [a, b, c] = shuffle(goods.filter((g) => !sp.includes(g)), rand);
      return [a, b, c];
    });
    const ok = wants.every((w) => w.some((g) => fogIds.includes(g))) && FAR_GOODS.every((g) => wants.some((w) => w.includes(g)));
    if (ok) break;
  }

  // deals: 여덟. 특산 둘, 찾는 것 셋, 나머지의 순서.
  const deals: GoodId[][] = specials.map((sp, i): GoodId[] => {
    const rest = shuffle(goods.filter((g) => !sp.includes(g) && !wants[i].includes(g)), rand).slice(0, 3);
    return [...sp, ...wants[i], ...rest];
  });

  // yard: 상점 부품 열둘 중 항구마다 서로 다른 셋. 넷이 합쳐 모두 있을 필요는 없다.
  const shopParts = (Object.keys(PARTS) as PartId[]).filter((p) => PARTS[p].shop);
  const yards: [PartId, PartId, PartId][] = ids.map((): [PartId, PartId, PartId] => {
    const [a, b, c] = shuffle(shopParts, rand);
    return [a, b, c];
  });

  // 뱃길: 먼 항구 넷을 고리로 잇고 대각선을 각각 반의 확률로 더한다. 그리고 다리 둘: 서로 다른 안개 항구 둘과 서로 다른 먼 항구 둘을 하나씩 잇는다. 가까운 항구는 그대로다.
  const routes: [PortId, PortId][] = [
    [ids[0], ids[1]],
    [ids[1], ids[2]],
    [ids[2], ids[3]],
    [ids[3], ids[0]],
  ];
  if (rand() < 0.5) routes.push([ids[0], ids[2]]);
  if (rand() < 0.5) routes.push([ids[1], ids[3]]);
  const fogPortIds = shuffle(sea.ports.filter((p) => p.region === "fog").map((p) => p.id), rand).slice(0, 2);
  const bridgeIds = shuffle(ids, rand).slice(0, 2);
  routes.push([fogPortIds[0], bridgeIds[0]]);
  routes.push([fogPortIds[1], bridgeIds[1]]);

  // 안개 항구: 먼 물건을 섞어 하나씩 준다. wants와 deals의 맨 뒤에 붙인다. 가까운 항구는 그대로다.
  const farGoods = shuffle([...FAR_GOODS], rand);
  let n = 0;
  const ports: SeaPort[] = sea.ports.map((p): SeaPort => {
    if (p.region !== "fog") return p;
    const good = farGoods[n++];
    return { ...p, wants: [...p.wants, good], deals: [...p.deals, good] };
  });
  const far: SeaPort[] = texts.map((t, i): SeaPort => ({
    id: t.id,
    region: "far",
    cell: cells[i],
    specials: [...t.specials],
    wants: wants[i],
    deals: deals[i],
    yard: yards[i],
    ...NOBODY,
  }));

  // 섬 이야기와 표시: 먼 항구와 섬 칸으로 정하고 sea.marks를 채운다.
  const isleCells = cells.slice(4);
  const { hints, marks } = hintsFor(far, isleCells, rand);

  return {
    ...sea,
    ports: [...ports, ...far],
    routes: [...sea.routes, ...routes],
    discoveries: [...sea.discoveries, ...picks.map((d, i) => ({ id: d.id, region: "far" as const, cell: isleCells[i], hint: hints[i] }))],
    marks,
  };
}

/** 해역마다 항구의 주인. 섞어서 하나씩 준다. */
const OWNERS: Record<Exclude<Region, "off">, Faction[]> = { near: ["blue", "blue", "lamp", "lamp"], fog: ["blue", "lamp", "red", "red"], far: ["blue", "lamp", "lamp", "red"] };

/** 항구마다 주인과 머무는 선원을, 안개 항구에는 파는 배도 정한다. 같은 직책의 두 선원은 서로 다른 해역에 있고, 배 넷은 모두 어느 항구에선가 판다. 같은 인자면 같은 결과다. */
export function addPeople(sea: Sea, seed: number): Sea {
  const rand = rng(seed ^ 0x2c1e77);
  const ids = Object.keys(CREW) as CrewId[];
  const home: Record<"near" | "fog", CrewId[]> = { near: [], fog: [] };
  for (const role of ROLES) {
    const [a, b] = shuffle(ids.filter((id) => CREW[id].role === role), rand);
    home.near.push(a);
    home.fog.push(b);
  }
  const people = { near: shuffle(home.near, rand), fog: shuffle(home.fog, rand) };
  const owners = { near: shuffle(OWNERS.near, rand), fog: shuffle(OWNERS.fog, rand) };
  // 안개 항구마다 배 둘: 섞은 넷에서 이웃한 둘씩이라 모두 두 번 나온다.
  const ships = shuffle(Object.keys(SHIPS) as ShipId[], rand);
  // 먼 항구는 따로 섞은 난수로 주인과 파는 배를 정한다. 앞의 두 해역의 난수 순서는 바꾸지 않는다.
  let farOwners: Faction[] = [];
  let farShips: ShipId[] = [];
  if (sea.ports.some((p) => p.region === "far")) {
    const frand = rng(seed ^ 0x3d9b21);
    farOwners = shuffle(OWNERS.far, frand);
    farShips = shuffle(Object.keys(SHIPS) as ShipId[], frand);
  }
  const nth = { near: 0, fog: 0, far: 0 };
  return {
    ...sea,
    ports: sea.ports.map((p): SeaPort => {
      if (p.region === "far") {
        const i = nth.far++;
        return { ...p, owner: farOwners[i], crew: null, ships: [farShips[i % 4], farShips[(i + 1) % 4]] };
      }
      if (p.region === "off") return p; // 주인은 addOff가 정한다
      const i = nth[p.region]++;
      return {
        ...p,
        owner: owners[p.region][i % 4],
        crew: people[p.region][i] ?? null,
        ships: p.region === "fog" ? [ships[i % 4], ships[(i + 1) % 4]] : [],
      };
    }),
  };
}

/** 앞 선장이 이름을 적어 이 바다에도 같은 자리에 있는 곳. by: 그 이름을 처음 지은 선장. */
export type Charted = { id: string; cell: Cell; name: string; by: number };
/** 지도 밖의 항구 하나와 둘째의 주인. */
const OFF_OWNERS: Faction[] = ["lamp", "blue"];

/** 가로와 세로 가운데 먼 쪽. 1이면 맞닿았다. */
const gap = (a: Cell, b: Cell): number => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));

/** 칸 여럿에서 서로 맞닿지 않게 n개를 고른다. 막히면 되짚어 다른 것을 고른다. 없으면 null. */
function apartCells(cells: Cell[], n: number): Cell[] | null {
  if (n === 0) return [];
  for (let i = 0; i + n <= cells.length; i++) {
    const rest = apartCells(cells.slice(i + 1).filter((c) => gap(c, cells[i]) > 1), n - 1);
    if (rest !== null) return [cells[i], ...rest];
  }
  return null;
}

/**
 * 지도 밖을 덧붙인다. addPeople 뒤에 부르고, 주인까지 여기서 정한다. 먼 바다가 없거나, 이미 있거나, 글이 모자라면 받은 sea.
 * 앞의 세 해역에서 달라지는 것은 먼 바다의 항구가 지도 밖의 물건 하나씩을 더 찾는 것뿐이다. kept(이름이 적힌 곳)는 그 칸에 모두 둔다.
 * 같은 인자면 같은 바다다.
 */
export function addOff(sea: Sea, seed: number, cat: RuleCatalog, codex: string[], kept: readonly Charted[]): Sea {
  const farPorts = sea.ports.filter((p) => p.region === "far");
  if (farPorts.length < 2 || sea.ports.some((p) => p.region === "off")) return sea;
  const offTexts = cat.ports.filter((p) => p.region === "off"), offDiscs = cat.discoveries.filter((d) => d.region === "off");
  if (offTexts.length < 2 || offDiscs.length < 6) return sea;
  const rand = rng(seed ^ 0x1b7e33);
  const old = kept.filter((k) => offDiscs.some((d) => d.id === k.id));

  // 항구: 고르게 섞어 둘을 뽑는다. 둘의 특산에 지도 밖 물건 둘이 모두 있어야 한다.
  let texts: RuleCatalog["ports"] = [];
  for (let tries = 0; ; tries++) {
    if (tries >= 200) throw new Error("지도 밖의 항구를 200번 안에 못 정했다");
    texts = shuffle(offTexts, rand).slice(0, 2);
    if (OFF_GOODS.every((g) => texts.some((t) => t.specials.includes(g)))) break;
  }

  // 이름 없는 곳: 도감에 없는 것을 먼저 넣고, 모자라면 있는 것으로 채운다.
  const fresh = shuffle(offDiscs.filter((d) => !old.some((k) => k.id === d.id)), rand);
  const picks = [...fresh.filter((d) => !codex.includes(d.id)), ...fresh.filter((d) => codex.includes(d.id))].slice(0, RULES.offFresh[old.length]);
  // 칸: 항구 둘은 이름이 적힌 곳을 피해 서로 네 칸 넘게 떨어진다. 이름 없는 곳은 어디와도 맞닿지 않는다.
  let docks: Cell[] = [], spots: Cell[] | null = null;
  for (let tries = 0; spots === null; tries++) {
    if (tries >= 1_000) throw new Error("지도 밖의 자리를 1,000번 안에 못 정했다");
    const all = shuffle(Array.from({ length: 48 }, (_, i): Cell => [i % 8, Math.floor(i / 8)]), rand).filter((c) => old.every((k) => gap(c, k.cell) > 0));
    const pairs = all.flatMap((a) => all.filter((b) => gap(a, b) >= 4).map((b): Cell[] => [a, b]));
    if (pairs.length === 0) continue;
    docks = pairs[Math.floor(rand() * pairs.length)];
    spots = apartCells(all.filter((c) => [...docks, ...old.map((k) => k.cell)].every((x) => gap(c, x) > 1)), picks.length);
  }

  // 찾는 물건 셋: 제 특산이 아닌 지도 밖 물건이 먼저, 나머지는 먼 물건. 다루는 것은 두 해역의 여섯이다.
  const shopParts = (Object.keys(PARTS) as PartId[]).filter((p) => PARTS[p].shop);
  const off = texts.map((t, i): SeaPort => {
    const [a, b, c] = [...offIds.filter((g) => !t.specials.includes(g)), ...shuffle(farIds.filter((g) => !t.specials.includes(g)), rand)];
    const [x, y, z] = shuffle(shopParts, rand);
    return { id: t.id, region: "off", cell: docks[i], specials: [...t.specials], wants: [a, b, c], deals: [...OFF_GOODS, ...FAR_GOODS], yard: [x, y, z], owner: OFF_OWNERS[i], crew: null, ships: [] };
  });

  // 뱃길: 두 항구를 잇고, 저마다 서로 다른 먼 바다의 항구 하나와 잇는다.
  const gates = shuffle(farPorts.map((p) => p.id), rand);
  const routes: [PortId, PortId][] = [[off[0].id, off[1].id], [gates[0], off[0].id], [gates[1], off[1].id]];
  // 먼 바다의 항구: 지도 밖의 물건을 하나씩 번갈아 준다. wants와 deals의 맨 뒤에 붙인다.
  const goods = shuffle([...OFF_GOODS], rand);
  let n = 0;
  const ports = sea.ports.map((p): SeaPort => {
    if (p.region !== "far") return p;
    const good = goods[n++ % goods.length];
    return { ...p, wants: [...p.wants, good], deals: [...p.deals, good] };
  });
  const cells = spots;
  return {
    ...sea,
    ports: [...ports, ...off],
    routes: [...sea.routes, ...routes],
    discoveries: [...sea.discoveries, ...old.map((k) => ({ id: k.id, region: "off" as const, cell: k.cell })), ...picks.map((d, i) => ({ id: d.id, region: "off" as const, cell: cells[i] }))],
  };
}

/** 이 항구가 사고파는 물건. 모르는 항구면 빈 배열. */
export const dealsOf = (sea: Sea, port: PortId): GoodId[] => sea.ports.find((p) => p.id === port)?.deals ?? [];

/** 이 선장이 가까운 바다에서 찾은 발견물의 수. 안개 앞에 서는 데 센다. */
export const nearFound = (g: Game): number => g.sea.discoveries.filter((d) => d.region === "near" && g.found.includes(d.id)).length;

/** 시세와 의뢰판에서 빠진 자리를 채운다. 있던 것은 그대로 둔다. */
export function openPorts(sea: Sea, market: Game["market"], offers: Game["offers"]): Pick<Game, "market" | "offers"> {
  const next = { market: { ...market }, offers: { ...offers } };
  for (const p of sea.ports) {
    const prices: Game["market"][string] = { ...market[p.id] };
    for (const g of p.deals) prices[g] ??= { flow: 1, steps: 0 };
    next.market[p.id] = prices;
    next.offers[p.id] ??= [];
  }
  return next;
}

/** 뱃길로 이어진 항구를 정렬해 돌려준다. 모르는 항구면 빈 배열. */
export function neighbors(sea: Sea, port: PortId): PortId[] {
  const known = new Set(sea.ports.map((p) => p.id));
  if (!known.has(port)) return [];
  const out = new Set<PortId>();
  for (const [a, b] of sea.routes) {
    if (a === port && known.has(b)) out.add(b);
    else if (b === port && known.has(a)) out.add(a);
  }
  return [...out].sort();
}

/** 해역마다 갈 수 있는 배의 등급. */
const GRADE: Record<Region, number> = { near: 1, fog: 2, far: 3, off: 4 };
/** 지금 등급으로 이 해역에 갈 수 있나. */
export const regionOpen = (g: Pick<Game, "grade">, region: Region): boolean => g.grade >= GRADE[region];

/** 둘 가운데 더 먼 해역. */
export function regionOf(sea: Sea, a: PortId, b?: PortId): Region {
  const regions = sea.ports.filter((p) => p.id === a || p.id === b).map((p) => p.region);
  return regions.includes("off") ? "off" : regions.includes("far") ? "far" : regions.includes("fog") ? "fog" : "near";
}

/** 지금 등급으로 뱃길 닿는 항구를 정렬해 돌려준다. 모르는 항구면 빈 배열. */
export function reach(g: Game, port: PortId): PortId[] {
  return neighbors(g.sea, port).filter((id) => regionOpen(g, regionOf(g.sea, id)));
}

/** 이 물건이 나는 해역에 갈 수 있나. 못 가는 해역의 물건은 이름도 보이지 않는다. */
export const goodOpen = (g: Pick<Game, "grade">, good: GoodId): boolean => regionOpen(g, offIds.includes(good) ? "off" : farIds.includes(good) ? "far" : fogIds.includes(good) ? "fog" : "near");

/** 이 선장이 이 항구에서 사고팔 수 있는 물건. 모르는 항구면 빈 배열. */
export const goodsAt = (g: Game, port: PortId): GoodId[] => dealsOf(g.sea, port).filter((x) => goodOpen(g, x));

/** 새 게임의 처음 상태. sea.ports[0]에 정박해 있다. kept: 앞 선장들이 이름을 적은 곳. */
export function newGame(seed: number, cat: RuleCatalog, codex: string[], kept: readonly Charted[] = []): Game {
  const sea = addOff(addPeople(addFar(addFog(makeSea(seed, cat, codex), seed, cat, codex), seed, cat, codex), seed), seed, cat, codex, kept);
  const { market, offers } = openPorts(sea, {}, {});
  return {
    seed,
    rolls: 0,
    revision: 0,
    sea,
    place: { at: "port", port: sea.ports[0].id, bought: {}, errandTaken: false },
    money: RULES.start.money,
    supply: RULES.start.supply,
    goods: {},
    hull: RULES.hullMax,
    grade: 1,
    ship: "plain",
    crew: [],
    rep: { blue: 0, lamp: 0, red: 0 },
    parts: { sail: "sail-plain", hold: "hold-plain", plate: "plate-plain", gun: "gun-plain", owned: ["sail-plain", "hold-plain", "plate-plain", "gun-plain"] },
    tailwindMs: 0,
    arrivals: 0,
    market,
    memo: {},
    rumors: [],
    offers,
    jobs: [],
    errand: null,
    found: [],
    beaten: [],
    met: [],
    helpers: [],
    log: [],
    fog: "no",
    far: "no",
    off: "no",
    drawn: [],
    glow: null,
    clues: {},
    tried: [],
    invested: {},
    dyes: { on: null, owned: [] },
    captain: newCaptain(1, null),
  };
}
