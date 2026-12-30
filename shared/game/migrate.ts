import { z } from "zod";
import type { RuleCatalog } from "../content/types";
import type { Captain, SavedState } from "../schema";
import { newCaptain } from "./captain";
import { FACTIONS, NEAR_GOODS } from "./rules";
import { standing } from "./rep";
import { addFar, addFog, addOff, addPeople, openPorts } from "./sea";

/** 형식 1에서 옮길 때 만지는 자리만 확인한다. 나머지는 그대로 넘기고, 옮긴 뒤 지금 형식으로 다시 검사한다. */
const thing = z.looseObject({});
const v1Schema = z.looseObject({
  version: z.literal(1),
  codex: z.array(z.string()),
  game: z.looseObject({
    seed: z.number(),
    sea: z.looseObject({ ports: z.array(thing), discoveries: z.array(thing) }),
    place: z.looseObject({ at: z.string(), voyage: thing.optional() }),
    parts: z.looseObject({ owned: z.array(z.string()) }),
    market: z.record(z.string(), thing),
    offers: z.record(z.string(), z.array(thing)),
    jobs: z.array(thing),
    errand: thing.nullable(),
  }),
});

/** 형식 2에서 옮길 때 만지는 자리. */
const v2Schema = z.looseObject({
  version: z.literal(2),
  codex: z.array(z.string()),
  game: z.looseObject({
    seed: z.number(),
    sea: z.looseObject({ ports: z.array(z.looseObject({ region: z.string() })) }),
    market: z.record(z.string(), thing),
    offers: z.record(z.string(), z.array(thing)),
    place: z.looseObject({ at: z.string(), voyage: z.looseObject({ fight: thing.nullable() }).optional() }),
  }),
});

/** 형식 3에서 옮길 때 만지는 자리. */
const v3Schema = z.looseObject({
  version: z.literal(3),
  game: z.looseObject({
    money: z.number(),
    crew: z.array(z.looseObject({ id: z.string(), tale: z.number() })),
    rep: z.record(z.string(), z.number()),
    beaten: z.array(z.string()),
    log: z.array(z.looseObject({ k: z.string(), faction: z.string().optional(), to: z.string().optional() })),
  }),
});

/** 형식 4에서 옮길 때 만지는 자리. */
const v4Schema = z.looseObject({
  version: z.literal(4),
  codex: z.array(z.string()),
  captains: z.array(thing),
  game: z.looseObject({
    seed: z.number(),
    sea: z.looseObject({ ports: z.array(z.looseObject({ region: z.string() })) }),
    market: z.record(z.string(), thing),
    offers: z.record(z.string(), z.array(thing)),
    captain: thing,
    log: z.array(z.looseObject({ k: z.string(), event: thing.nullable().optional(), also: thing.optional() })),
  }),
});

/** 옛 형식이면 한 번호씩 지금 형식까지 옮긴다. 다른 것은 받은 그대로 돌려준다. */
export function migrate(raw: unknown, cat: RuleCatalog): unknown {
  return toV5(toV4(toV3(toV2(raw, cat), cat)), cat);
}

/** 형식 4면 5로 옮긴다: 지도 밖을 덧붙이고, 항해 일지의 사건 둘을 배열 하나로 합치고, 이름을 적을 자리를 둔다. */
function toV5(raw: unknown, cat: RuleCatalog): unknown {
  const old = v4Schema.safeParse(raw);
  if (!old.success) return raw;
  const { game: g, codex, captains } = old.data;
  // 자리의 속까지는 여기서 보지 않았다. 어긋난 파일은 덧붙이다 던질 수 있으니 깨진 파일로 넘긴다.
  try {
    type Game = SavedState["game"];
    const sea = addOff(g.sea as unknown as Game["sea"], g.seed, cat, codex, []);
    const log = g.log.map((e) => {
      if (e.k !== "voyage") return e;
      const { event, also, ...rest } = e;
      return { ...rest, events: [event, also].filter((x) => x !== null && x !== undefined) };
    });
    return {
      ...old.data,
      version: 5,
      captains: captains.map((p) => ({ ...p, names: [] })),
      game: { ...g, sea, ...openPorts(sea, g.market as Game["market"], g.offers as unknown as Game["offers"]), log, off: "no", drawn: [], glow: null, captain: { ...g.captain, names: [] } },
    };
  } catch {
    return raw;
  }
}

/** 형식 3이면 4로 옮긴다: 첫째 선장의 기록을 지금 아는 것으로 채운다. 모르는 것(첫 출항의 때, 싸운 적)은 null로 둔다. */
function toV4(raw: unknown): unknown {
  const old = v3Schema.safeParse(raw);
  if (!old.success) return raw;
  const { game: g } = old.data;
  const fought = g.beaten.length > 0 || g.log.some((e) => e.k === "fight");
  const kin = FACTIONS.filter((f) => standing(g.rep[f] ?? 0) === "kin" || g.log.some((e) => e.k === "rep" && e.faction === f && e.to === "kin"));
  const captain: Captain = { ...newCaptain(1, null), best: g.money, fought: fought ? true : null, kin };
  // 탄 사람과 내린 사람 모두의 사연을 센다. 안 들은 사람은 적지 않는다.
  const tales = Object.fromEntries(g.crew.filter((m) => m.tale > 0).map((m) => [m.id, m.tale]));
  return { ...old.data, version: 4, game: { ...g, captain }, tales, captains: [] };
}

/** 형식 2면 3으로 옮긴다: 먼 바다를 덧붙이고, 항구마다 주인과 손님과 파는 배를 정하고, 배의 종류와 선원과 평판을 처음 값으로 둔다. */
function toV3(raw: unknown, cat: RuleCatalog): unknown {
  const old = v2Schema.safeParse(raw);
  if (!old.success) return raw;
  const { game: g, codex } = old.data;
  try {
    type Game = SavedState["game"];
    const sea = addPeople(addFar({ ...(g.sea as unknown as Game["sea"]), marks: [] }, g.seed, cat, codex), g.seed);
    const v = g.place.voyage;
    const place = v === undefined || v.fight === null ? g.place : { ...g.place, voyage: { ...v, fight: { ...v.fight, aids: [] } } };
    return { ...old.data, version: 3, game: {
      ...g, sea, place, ...openPorts(sea, g.market as Game["market"], g.offers as unknown as Game["offers"]),
      ship: "plain", crew: [], rep: { blue: 0, lamp: 0, red: 0 }, far: "no", clues: {}, tried: [], invested: {}, dyes: { on: null, owned: [] },
    } };
  } catch {
    return raw;
  }
}

/** 형식 1이면 2로 옮긴다: 있던 바다는 그대로 두고 안개 해역을 덧붙인다. 다른 것은 받은 그대로 돌려준다. */
function toV2(raw: unknown, cat: RuleCatalog): unknown {
  const old = v1Schema.safeParse(raw);
  if (!old.success) return raw;
  const { game: g, codex } = old.data;
  const job = (j: Record<string, unknown>) => ({ ...j, foe: null });
  const near = {
    ...g.sea,
    ports: g.sea.ports.map((p) => ({ ...p, region: "near", deals: [...NEAR_GOODS] })),
    discoveries: g.sea.discoveries.map((d) => ({ ...d, region: "near" })),
  };
  const offers = Object.fromEntries(Object.entries(g.offers).map(([port, list]) => [port, list.map(job)]));
  // 자리의 속까지는 여기서 보지 않았다. 어긋난 파일은 덧붙이다 던질 수 있으니 깨진 파일로 넘긴다.
  try {
    type Game = SavedState["game"];
    const sea = addFog(near as unknown as Game["sea"], g.seed, cat, codex);
    return {
      ...old.data,
      version: 2,
      game: {
        ...g,
        sea,
        ...openPorts(sea, g.market as Game["market"], offers as unknown as Game["offers"]),
        place: g.place.voyage === undefined ? g.place : { ...g.place, voyage: { ...g.place.voyage, fight: null } },
        parts: { ...g.parts, plate: "plate-plain", gun: "gun-plain", owned: [...g.parts.owned, "plate-plain", "gun-plain"] },
        jobs: g.jobs.map(job),
        errand: g.errand === null ? null : job(g.errand),
        beaten: [],
      },
    };
  } catch {
    return raw;
  }
}
