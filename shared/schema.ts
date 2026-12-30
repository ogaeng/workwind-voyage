import { z } from "zod";
import { CREW, DREAMS, FACTIONS, FOE_MOVES, FOES, GOODS, MARKS, MOVES, PARTS, SHIPS, SKILLS } from "./game/rules";
import { okName } from "./game/name";

const ms = z.number().nonnegative();
const at = z.number();
const id = z.string().min(1);
const count = z.number().int().nonnegative();
const index = z.number().int().nonnegative();
const keys = <K extends string>(o: Record<K, unknown>): [K, ...K[]] => Object.keys(o) as [K, ...K[]];

// ── 시계와 알림 ──
/** 이 시간 동안 함께 일한 에이전트(정렬된 ID). */
export const sliceSchema = z.object({ ms, agents: z.array(id) });
export type Slice = z.infer<typeof sliceSchema>;

export const agentClockSchema = z.object({
  turnId: z.string().nullable(),
  workspaceId: z.string().nullable(),
  child: z.boolean(),
  workedMs: ms,
  /** 아직 답하지 않은 승인 요청 ID. */
  pending: z.array(z.string()),
});
export type AgentClock = z.infer<typeof agentClockSchema>;

export const clockSchema = z.object({
  at,
  agents: z.record(z.string(), agentClockSchema),
  titles: z.record(z.string(), z.string().nullable()),
});
export type Clock = z.infer<typeof clockSchema>;

export const noticeSchema = z.object({ agentId: id, at });
export type Notice = z.infer<typeof noticeSchema>;

export type RunningAgent = {
  agentId: string;
  turnId: string | null;
  startedAt: number;
  title: string | null;
  workspaceId: string | null;
  child: boolean;
  pending: string[];
};

export const problemSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("broken"), path: z.string() }),
  z.object({ kind: z.literal("newer") }),
  z.object({ kind: z.literal("unsaved") }),
  /** 저장하지 못해 은퇴를 미뤘다. */
  z.object({ kind: z.literal("retire") }),
]);
export type Problem = z.infer<typeof problemSchema>;

// ── 바다 ──
export const goodIdSchema = z.enum(keys(GOODS));
export type GoodId = z.infer<typeof goodIdSchema>;
export const partIdSchema = z.enum(keys(PARTS));
export type PartId = z.infer<typeof partIdSchema>;
export type PortId = string;
/** 가까운 바다, 안개 해역, 먼 바다, 지도 밖. */
export const regionSchema = z.enum(["near", "fog", "far", "off"]);
/** 그림 묶음. near는 늘, 나머지는 쓸 때가 되면 받는다. */
export const packSchema = z.enum(["near", "fog", "crew", "far", "off", "dream"]);
export type Pack = z.infer<typeof packSchema>;
export type Region = z.infer<typeof regionSchema>;
export const foeIdSchema = z.enum(keys(FOES));
export type FoeId = z.infer<typeof foeIdSchema>;
export const shipIdSchema = z.enum(keys(SHIPS));
export type ShipId = z.infer<typeof shipIdSchema>;
export const factionSchema = z.enum(FACTIONS);
export type Faction = z.infer<typeof factionSchema>;
export const crewIdSchema = z.enum(keys(CREW));
export type CrewId = z.infer<typeof crewIdSchema>;
export const skillSchema = z.enum(SKILLS);
export type Skill = z.infer<typeof skillSchema>;
/** 큰 꿈: 상단, 약속, 붉은 돛, 새 이름 적기. */
export const dreamIdSchema = z.enum(DREAMS);
export type DreamId = z.infer<typeof dreamIdSchema>;
/** 선장의 이름. 앞뒤 빈칸을 떼고, 보이는 글자가 있고, 줄바꿈과 제어 문자가 없다. 이모지도 한 글자로 센다. */
/** 새로 짓는 이름. 저장된 이름은 이것으로 검사하지 않는다. 규칙이 바뀌어도 옛 저장이 열려야 한다. */
export const nameSchema = z.string().trim().refine(okName);
/** 지도에 새로 적는 이름. 겹치는 이름을 가리려고 한글을 한 모양(NFC)으로 맞춘다. 저장된 이름은 이것으로 검사하지 않는다. */
export const placeNameSchema = z.string().normalize("NFC").trim().refine(okName);
/** 전투에서 고르는 것: 여덟 행동과 선원의 재주. */
export const moveSchema = z.enum([...MOVES, ...SKILLS]);
export type Move = z.infer<typeof moveSchema>;
export const foeMoveSchema = z.enum(FOE_MOVES);
export type FoeMove = z.infer<typeof foeMoveSchema>;
/** 물건마다의 수. 없는 것은 0이다. */
export const countsSchema = z.partialRecord(goodIdSchema, count);
export type Counts = z.infer<typeof countsSchema>;
const size = z.enum(["s", "m", "l"]);
export type Size = z.infer<typeof size>;

const cell = z.tuple([z.number().int().min(0).max(7), z.number().int().min(0).max(5)]);
export type Cell = z.infer<typeof cell>;
/** 지도 밖에서 마지막에 들은 쪽: 떠났던 칸과 방향. 가리킨 곳은 적지 않는다. */
export const glowSchema = z.object({ from: cell, east: z.boolean(), south: z.boolean() });
/** 지도에 적은 이름. 마지막 섬은 id가 "last"이고 칸이 없다. */
export const namedSchema = z.object({ id, cell: cell.nullable(), name: z.string() });
export type Named = z.infer<typeof namedSchema>;
const route = z.tuple([id, id]);
/** 먼 바다의 해도에 보이는 표시. */
export const markSchema = z.enum(MARKS);
export type Mark = z.infer<typeof markSchema>;
/** 숨은 섬을 짚는 세 이야기. dir: 그 항구의 북동·북서·남동·남서(항구를 지나는 줄도 든다), dist: 그 항구에서 0 가깝다 1 조금 멀다 2 아주 멀다, mark: 그 칸의 표시. */
export const hintSchema = z.object({
  dir: z.object({ port: id, side: z.enum(["ne", "nw", "se", "sw"]) }),
  dist: z.object({ port: id, band: z.union([z.literal(0), z.literal(1), z.literal(2)]) }),
  mark: markSchema,
});
export type Hint = z.infer<typeof hintSchema>;
export const seaPortSchema = z.object({
  id,
  region: regionSchema,
  cell,
  specials: z.tuple([goodIdSchema, goodIdSchema]),
  wants: z.array(goodIdSchema).min(3).max(5),
  /** 이 항구가 사고파는 물건. 특산과 찾는 물건이 모두 들어 있다. */
  deals: z.array(goodIdSchema).min(1),
  yard: z.array(partIdSchema),
  /** 이 항구를 맡은 세력. */
  owner: factionSchema,
  /** 이 항구의 주점에 머무는 선원. */
  crew: crewIdSchema.nullable(),
  /** 조선소에서 바꿔 주는 배. */
  ships: z.array(shipIdSchema),
});
export type SeaPort = z.infer<typeof seaPortSchema>;
export const seaSchema = z.object({
  ports: z.array(seaPortSchema).min(1),
  routes: z.array(route),
  /** hint는 먼 바다의 섬에만 있다. */
  discoveries: z.array(z.object({ id, region: regionSchema, cell, hint: hintSchema.optional() })),
  /** 먼 바다 48칸의 표시(왼쪽 위부터 가로로). 먼 바다가 없으면 빈 배열. */
  marks: z.array(markSchema.nullable()),
});
export type Sea = z.infer<typeof seaSchema>;

/** 사건이나 의뢰에서 실제로 얻고 잃은 것. 옛 저장에는 없다. */
export const gotSchema = z.object({
  /** 사건에서 고르며 낸 돈. */
  paid: count.optional(),
  money: count.optional(),
  /** n: 실은 수, of: 받을 수 있던 수. 창고가 모자라면 n이 작다. */
  goods: z.object({ good: goodIdSchema, n: count, of: count }).optional(),
  lost: count.optional(),
  hurt: count.optional(),
  /** 이 사건에서 찾은 발견물. */
  found: id.optional(),
  /** 전리품으로 얻은 부품. */
  part: partIdSchema.optional(),
  rumor: z.object({ port: id, good: goodIdSchema, dir: z.enum(["up", "down"]) }).optional(),
  /** 들은 숨은 섬 이야기와 그것이 몇째인지. */
  clue: z.object({ id, step: z.union([z.literal(1), z.literal(2), z.literal(3)]) }).optional(),
});
export type Got = z.infer<typeof gotSchema>;

export const voyageEventSchema = z.object({
  id,
  atMs: ms,
  state: z.enum(["ahead", "open", "done", "passed"]),
  choice: index.nullable(),
  outcome: index.nullable(),
  got: gotSchema.optional(),
});
export type VoyageEvent = z.infer<typeof voyageEventSchema>;

// ── 전투 ──
export const sideSchema = z.object({ hull: count, sail: count, crew: count });
export type Side = z.infer<typeof sideSchema>;
const fightEnd = z.enum(["win", "lose", "part"]);
const fightShape = {
  foe: foeIdSchema,
  /** 싸움이 열린 사건의 번호. */
  event: index,
  me: sideSchema,
  them: sideSchema,
  /** 0 멂, 1 중간, 2 가까움. */
  range: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  /** -1 상대 편, 0 없음, 1 우리 편. */
  wind: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
  turn: count,
  /** 고칠 수 있는 남은 횟수. */
  mends: count,
  /** 방금 우리와 상대가 한 행동. */
  mine: moveSchema.nullable(),
  last: foeMoveSchema.nullable(),
  /** 상대가 할 것처럼 보이는 행동. */
  shown: foeMoveSchema,
  /** 방금 한 수에서 우리가 잃은 것(me)과 상대가 잃은 것(them). */
  hits: z.object({ me: sideSchema, them: sideSchema }).nullable(),
  /** 아직 쓰지 않은 선원의 재주. */
  aids: z.array(skillSchema),
  /** 전리품 흥정을 썼다. 그럴 때만 있다. */
  haul: z.literal(true).optional(),
  /** 있으면 결과를 보는 중이다. */
  end: fightEnd.nullable(),
};
/** next: 상대가 정말로 할 행동. 화면에 보내지 않는다. */
export const fightSchema = z.object({ ...fightShape, next: foeMoveSchema });
export type Fight = z.infer<typeof fightSchema>;

export const voyageSchema = z.object({
  from: id,
  to: id,
  lengthMs: ms,
  sailedMs: ms,
  /** 보급이 모자란 채로 떠났나. */
  short: z.boolean(),
  events: z.array(voyageEventSchema),
  fight: fightSchema.nullable(),
  /** 탐사: 이 칸에 갔다가 떠난 항구로 돌아온다. 그럴 때만 있다. */
  explore: cell.optional(),
  /** 마지막 항해. won: 장면이 좋게 끝났다, seen: 결과까지 다 봤다. turns와 mate는 기함을 이겼을 때만 있다. 그럴 때만 있다. */
  last: z.object({ dream: dreamIdSchema, won: z.boolean(), seen: z.boolean(), turns: count.optional(), mate: z.literal(true).optional() }).optional(),
});
export type Voyage = z.infer<typeof voyageSchema>;

export const placeSchema = z.discriminatedUnion("at", [
  /** bought: 이번 정박에서 산 수. 파는 값에서 뺀다. */
  z.object({
    at: z.literal("port"), port: id, bought: countsSchema, errandTaken: z.boolean(),
    /** 이번 정박에서 실제로 지불한 단가(산 순서)와 심부름으로 받은 보급. */
    paid: z.partialRecord(goodIdSchema, z.array(count)).optional(),
    errandSupply: count.optional(),
    /** 이번 정박에서 한턱냈다. 그럴 때만 있다. */
    treated: z.literal(true).optional(),
    /** 이번 정박에서 섬 이야기를 들었다, 사연을 들었다. 그럴 때만 있다. */
    asked: z.literal(true).optional(),
    told: z.literal(true).optional(),
    /** 들어오며 받은 투자의 몫. */
    share: count.optional(),
  }),
  z.object({ at: z.literal("sea"), voyage: voyageSchema }),
]);
export type Place = z.infer<typeof placeSchema>;

export const rumorSchema = z.object({
  id,
  /** 들을 수 있는 항구. */
  from: id,
  port: id,
  good: goodIdSchema,
  dir: z.enum(["up", "down"]),
  real: z.boolean(),
  /** 몇 번 더 항구에 들어가면 끝나는지. */
  left: count,
  teller: id,
  heard: z.boolean(),
});
export type Rumor = z.infer<typeof rumorSchema>;

export const giftSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("money"), size }),
  z.object({ kind: z.literal("goods"), good: goodIdSchema, size }),
  z.object({ kind: z.literal("part"), part: partIdSchema }),
  /** 숨은 섬 이야기 하나. 먼 바다의 의뢰에만 있다. */
  z.object({ kind: z.literal("clue") }),
]);
export type Gift = z.infer<typeof giftSchema>;

export const jobSchema = z.object({
  id,
  /** shared/content/의 부탁 글 ID. 심부름은 "errand". */
  text: id,
  kind: z.enum(["carry", "fetch", "ride", "errand", "hunt"]),
  /** 현상금이 걸린 상대. */
  foe: foeIdSchema.nullable(),
  from: id,
  to: id,
  good: goodIdSchema.nullable(),
  count,
  cells: count,
  pay: count,
  gift: giftSchema.nullable(),
  /** 한쪽 편을 드는 의뢰: 마치면 up이 좋아하고 down이 싫어한다. 그럴 때만 있다. */
  side: z.object({ up: factionSchema, down: factionSchema }).optional(),
});
export type Job = z.infer<typeof jobSchema>;

/** 평판의 다섯 단계: 적대, 냉랭, 보통, 우호, 한식구. */
export const standingSchema = z.enum(["hostile", "cold", "plain", "warm", "kin"]);
export type Standing = z.infer<typeof standingSchema>;

const loggedEvent = z.object({ id, choice: index, outcome: index, got: gotSchema.optional() });
const logBase = { n: count, at };
export const logEntrySchema = z.discriminatedUnion("k", [
  z.object({
    ...logBase, k: z.literal("voyage"), from: id, to: id,
    /** 고른 사건. 만난 순서다. */
    events: z.array(loggedEvent),
    /** 마지막 항해였다. 떠난 항구로 돌아오는 탐사와 가른다. */
    last: z.object({ dream: dreamIdSchema, won: z.boolean() }).optional(),
  }),
  z.object({ ...logBase, k: z.literal("found"), id }),
  z.object({ ...logBase, k: z.literal("job"), text: id, to: id, pay: count.optional(), got: gotSchema.optional() }),
  z.object({ ...logBase, k: z.literal("part"), part: partIdSchema }),
  z.object({ ...logBase, k: z.literal("grade"), grade: count }),
  z.object({ ...logBase, k: z.literal("fog") }),
  z.object({ ...logBase, k: z.literal("far") }),
  z.object({ ...logBase, k: z.literal("off") }),
  /** 옛 해도 조각을 얻었다. got: 그때까지 모은 수. */
  z.object({ ...logBase, k: z.literal("shard"), got: count }),
  /** 지도에 이름을 적었다. id: 곳. 이름은 captain.names에서 읽는다. */
  z.object({ ...logBase, k: z.literal("name"), id }),
  z.object({ ...logBase, k: z.literal("invest"), port: id, step: count }),
  /** 선원의 사연을 들었다. part: 몇째 토막(0부터). */
  z.object({ ...logBase, k: z.literal("tale"), crew: crewIdSchema, part: index, got: gotSchema.optional() }),
  z.object({ ...logBase, k: z.literal("ship"), ship: shipIdSchema }),
  z.object({ ...logBase, k: z.literal("dye"), dye: id }),
  z.object({ ...logBase, k: z.literal("crew"), crew: crewIdSchema }),
  /** 평판의 단계가 바뀌었다. up: 좋아졌나. */
  z.object({ ...logBase, k: z.literal("rep"), faction: factionSchema, to: standingSchema, up: z.boolean() }),
  z.object({ ...logBase, k: z.literal("fight"), foe: foeIdSchema, end: fightEnd, got: gotSchema.optional() }),
  /** 꿈의 걸음을 채웠다. */
  z.object({ ...logBase, k: z.literal("step"), dream: dreamIdSchema, step: z.union([z.literal(1), z.literal(2)]) }),
  /** 꿈을 이뤘다. */
  z.object({ ...logBase, k: z.literal("dream"), dream: dreamIdSchema }),
]);
export type LogEntry = z.infer<typeof logEntrySchema>;

const dyesSchema = z.object({ on: id.nullable(), owned: z.array(id) });
const partsSchema = z.object({ sail: partIdSchema, hold: partIdSchema, plate: partIdSchema, gun: partIdSchema, owned: z.array(partIdSchema) });
/** 한 번이라도 태운 선원. aboard가 아니면 처음 만난 주점에서 기다린다. */
export const mateSchema = z.object({
  id: crewIdSchema,
  aboard: z.boolean(),
  mood: count,
  /** 함께한 항해 수. */
  sailed: count,
  /** 들은 사연의 수. */
  tale: count,
});
export type Mate = z.infer<typeof mateSchema>;
export const repSchema = z.object({ blue: z.number().int(), lamp: z.number().int(), red: z.number().int() });
export type Rep = z.infer<typeof repSchema>;
const memoSchema = z.object({ n: count, sell: countsSchema });
const fogSchema = z.enum(["no", "new", "seen"]);

/** 지금의 선장. 꿈의 걸음은 따로 적지 않고 되돌아가지 않는 기록으로 센다. */
export const captainSchema = z.object({
  /** 몇째 선장인가. */
  n: z.number().int().positive(),
  name: z.string().nullable(),
  dream: dreamIdSchema.nullable(),
  /** 꿈을 물었나. new는 아직 답하지 않은 것. */
  ask: z.enum(["no", "new", "seen"]),
  /** 꿈을 바꾼 적이 있나. 한 번만 된다. */
  changed: z.boolean(),
  /** 이룬 꿈의 기록. choice: 마지막 장면에서 고른 것, turns·mate: 기함을 이긴 수와 맡겼는지, seen: 이룬 것을 선장 칸에서 봤다. */
  done: z.object({ choice: index, turns: count.optional(), mate: z.literal(true).optional(), seen: z.literal(true).optional() }).nullable(),
  /** 가장 많이 쥔 돈. */
  best: count,
  /** 첫 출항. 옮겨 온 저장이라 모르면 null. */
  since: at.nullable(),
  /** 싸운 적. 옮겨 온 저장이라 모르면 null. */
  fought: z.boolean().nullable(),
  /** 한 번이라도 한식구가 된 세력. */
  kin: z.array(factionSchema),
  /** 이 선장이 지도에 적은 이름. 적은 순서다. */
  names: z.array(namedSchema),
}).refine(c => c.done === null || c.dream !== null, { path: ["dream"] });
export type Captain = z.infer<typeof captainSchema>;
/** 지난 선장의 기록. 이야기 글이 아니라 이야기를 짓는 데 쓸 id와 수만 담는다. */
export const pastSchema = z.object({
  n: captainSchema.shape.n,
  name: captainSchema.shape.name,
  dream: dreamIdSchema,
  done: captainSchema.shape.done.unwrap(),
  since: captainSchema.shape.since,
  until: at,
  arrivals: count,
  /** 시작한 항구. */
  start: id,
  /** 문장을 고르는 수. 씨앗은 적지 않는다. */
  tone: index,
  look: z.object({ ship: shipIdSchema, sail: partIdSchema, dye: id.nullable(), grade: count }),
  crew: z.array(z.object({ id: crewIdSchema, sailed: count, tale: count })),
  /** 다음 선장과 함께 간 사람. */
  heir: crewIdSchema.nullable(),
  found: z.array(id),
  best: count,
  /** 끝까지 키운 항구. */
  grown: z.array(id),
  beaten: z.array(foeIdSchema),
  fought: captainSchema.shape.fought,
  names: captainSchema.shape.names,
});
export type Past = z.infer<typeof pastSchema>;
/** 선원마다 들은 사연의 수. 선장이 바뀌어도 남는다. 0은 적지 않는다. */
export const talesSchema = z.partialRecord(crewIdSchema, count);
export type Tales = z.infer<typeof talesSchema>;

export const gameSchema = z.object({
  seed: z.number().int(),
  /** 지금까지 난수를 꺼낸 행동의 수. */
  rolls: count,
  revision: count,
  sea: seaSchema,
  place: placeSchema,
  money: count,
  goods: countsSchema,
  supply: count,
  hull: z.number().int().positive(),
  grade: z.number().int().min(1).max(4),
  ship: shipIdSchema,
  parts: partsSchema,
  /** 태운 순서. */
  crew: z.array(mateSchema),
  rep: repSchema,
  tailwindMs: ms,
  /** 항구에 들어간 횟수. */
  arrivals: count,
  /** steps: 내가 사고팔아 움직인 정도. 사면 +1, 팔면 -1. */
  market: z.record(z.string(), z.partialRecord(goodIdSchema, z.object({ flow: z.number().positive(), steps: z.number() }))),
  /** 떠날 때 본 파는 값. */
  memo: z.record(z.string(), memoSchema),
  rumors: z.array(rumorSchema),
  offers: z.record(z.string(), z.array(jobSchema)),
  jobs: z.array(jobSchema),
  errand: jobSchema.nullable(),
  /** 이 선장이 찾은 발견물. */
  found: z.array(id),
  /** 이긴 상대. 처음 이긴 순서다. */
  beaten: z.array(foeIdSchema),
  /** 최근에 만난 사건. */
  met: z.array(id),
  /** 이 항해를 민 에이전트. */
  helpers: z.array(id),
  log: z.array(logEntrySchema),
  /** 일지에서 버려진 줄의 단골 점수. 일지가 넘친 적이 없으면 없다. */
  bonds: z.record(z.string(), count).optional(),
  /** 일지에서 빠진 방문 수. 두 번 이상은 2로 남긴다. */
  pastVisits: z.record(z.string(), count).optional(),
  /** 안개 앞에 섰나. new는 아직 화면에서 보지 않은 것. */
  fog: fogSchema,
  /** 먼 바다로 나섰나. */
  far: fogSchema,
  /** 지도 밖으로 나섰나. */
  off: fogSchema,
  /** 지도 밖에서 밝힌 칸. 항구 둘레는 처음부터 밝아서 적지 않는다. */
  drawn: z.array(cell),
  glow: glowSchema.nullable(),
  /** 숨은 섬마다 들은 이야기의 수. 못 들은 섬은 없다. */
  clues: z.record(z.string(), z.union([z.literal(1), z.literal(2), z.literal(3)])),
  /** 뒤져 보고 비어 있던 칸. */
  tried: z.array(cell),
  /** 항구마다 투자한 단계. 안 한 항구는 없다. */
  invested: z.record(z.string(), z.union([z.literal(1), z.literal(2), z.literal(3)])),
  /** 돛 물감. 이름은 파는 항구의 id다. on이 null이면 물들이지 않은 돛. */
  dyes: dyesSchema,
  captain: captainSchema,
});
export type Game = z.infer<typeof gameSchema>;

/** voyage.json */
export const savedStateSchema = z.object({
  version: z.literal(5),
  game: gameSchema,
  /** 선장이 바뀌어도 남는 발견 도감. */
  codex: z.array(id),
  tales: talesSchema,
  /** 지난 선장들. 은퇴한 순서다. */
  captains: z.array(pastSchema),
  clock: clockSchema,
  notices: z.array(noticeSchema),
});
export type SavedState = z.infer<typeof savedStateSchema>;

// ── 행동 ──
const some = z.number().int().positive().max(999);
export const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("depart"), to: id }),
  z.object({ type: z.literal("enter"), lastName: placeNameSchema.optional() }),
  z.object({ type: z.literal("choose"), event: index, choice: index }),
  z.object({ type: z.literal("buy"), good: goodIdSchema, count: some }),
  z.object({ type: z.literal("sell"), good: goodIdSchema, count: some }),
  z.object({ type: z.literal("supply"), count: some }),
  z.object({ type: z.literal("sellSupply"), count: some }),
  z.object({ type: z.literal("hear") }),
  z.object({ type: z.literal("accept"), job: id }),
  z.object({ type: z.literal("abandon"), job: id }),
  z.object({ type: z.literal("hand"), job: id }),
  z.object({ type: z.literal("errand") }),
  z.object({ type: z.literal("repair") }),
  z.object({ type: z.literal("buyPart"), part: partIdSchema }),
  z.object({ type: z.literal("fitPart"), part: partIdSchema }),
  z.object({ type: z.literal("upgrade") }),
  z.object({ type: z.literal("buyShip"), ship: shipIdSchema }),
  /** 이 항구의 물감을 사서 바로 칠한다. */
  z.object({ type: z.literal("buyDye") }),
  /** 가진 물감으로 칠한다. null이면 처음 돛으로 돌아간다. */
  z.object({ type: z.literal("wearDye"), dye: id.nullable() }),
  z.object({ type: z.literal("hire"), crew: crewIdSchema }),
  /** 태운 선원 모두에게 한턱낸다. */
  z.object({ type: z.literal("treat") }),
  z.object({ type: z.literal("fogSeen") }),
  z.object({ type: z.literal("farSeen") }),
  z.object({ type: z.literal("offSeen") }),
  /** 지도에 이름을 적거나 고친다. at: 곳의 id, 마지막 섬은 "last". */
  z.object({ type: z.literal("name"), at: id, name: placeNameSchema }),
  /** 지도 밖의 항구에서 안 팔리는 물건 하나를 모두 부두에 내려 둔다. */
  z.object({ type: z.literal("drop"), good: goodIdSchema }),
  /** 먼 바다의 칸 하나를 뒤지러 떠난다. */
  z.object({ type: z.literal("explore"), cell }),
  /** 주점에서 숨은 섬 이야기를 산다. */
  z.object({ type: z.literal("askClue") }),
  z.object({ type: z.literal("invest") }),
  z.object({ type: z.literal("tale"), crew: crewIdSchema }),
  z.object({ type: z.literal("fight"), move: moveSchema }),
  /** 남은 수를 부선장에게 맡긴다. */
  z.object({ type: z.literal("mate") }),
  /** 끝난 전투의 결과를 다 봤다. */
  z.object({ type: z.literal("fightSeen") }),
  /** 꿈을 고르거나 바꾼다. name은 아직 이름이 없는 첫 선장만 쓴다. */
  z.object({ type: z.literal("dream"), dream: dreamIdSchema, name: nameSchema.optional() }),
  z.object({ type: z.literal("dreamLater") }),
  /** 마지막 항해를 떠난다. */
  z.object({ type: z.literal("last") }),
  /** 마지막 장면의 결과를 다 봤다. */
  z.object({ type: z.literal("lastSeen") }),
  /** 꿈을 이룬 것을 선장 칸에서 봤다. */
  z.object({ type: z.literal("dreamSeen") }),
  /** 은퇴한다. captain: 보낼 때 본 선장의 번호. 저장이 끝나야 하므로 엔진이 맡는다. */
  z.object({ type: z.literal("retire"), captain: z.number().int().positive(), heir: crewIdSchema.nullable(), name: nameSchema }),
]);
export type Action = z.infer<typeof actionSchema>;

// ── 화면에 보내는 것. 숨은 것(발견물의 자리, 거짓 소문, 앞에 있을 사건, 상대의 진짜 다음 행동)은 넣지 않는다 ──
export const viewSchema = z.object({
  revision: count,
  /** 일바람이 부나: 일하는 에이전트가 있다. */
  blowing: z.boolean(),
  money: count,
  supply: count,
  hull: count,
  grade: count,
  arrivals: count,
  cells: z.object({ used: count, max: count }),
  goods: countsSchema,
  ship: shipIdSchema,
  parts: partsSchema,
  dyes: dyesSchema,
  crew: z.array(mateSchema),
  rep: repSchema,
  hasTailwind: z.boolean(),
  tailwindMs: ms,
  ports: z.array(z.object({ id, region: regionSchema, cell, owner: factionSchema, known: z.boolean(), memo: memoSchema.nullable() })),
  routes: z.array(route),
  sea: z.object({
    from: id,
    to: id,
    lengthMs: ms,
    sailedMs: ms,
    arrived: z.boolean(),
    short: z.boolean(),
    events: z.array(z.object({
      index, id, atMs: ms, state: z.enum(["open", "done", "passed"]), choice: index.nullable(), outcome: index.nullable(), got: gotSchema.optional(),
      /** 선택마다 치를 수 있나. */
      can: z.array(z.boolean()),
    })),
    /** 탐사 중이면 가는 칸. */
    explore: cell.optional(),
    /** 마지막 항해면 그 꿈과 장면의 형편. */
    last: z.object({ dream: dreamIdSchema, scene: z.enum(["ahead", "open", "name", "result", "seen"]) }).optional(),
    fight: z.object({
      ...fightShape,
      can: z.array(moveSchema),
      /** 보이는 행동대로라면 이 수에 잃을 것. 할 수 있는 행동만 있다. mend는 고치기에만 있고, 나아질 양이다. */
      guess: z.partialRecord(moveSchema, z.object({ them: sideSchema, me: sideSchema, mend: z.object({ hull: count, sail: count, crew: count.optional() }).optional() })),
    }).nullable(),
  }).nullable(),
  port: z.object({
    id,
    goods: z.array(z.object({
      good: goodIdSchema, mark: z.enum(["special", "want", "plain"]),
      /** 내가 많이 사고팔아 평소보다 비싸지거나(up) 싸진(down) 것. */
      swing: z.enum(["up", "down"]).nullable(), buy: count, sell: count,
      buyTotals: z.array(count), sellTotals: z.array(count),
    })),
    yard: z.array(partIdSchema),
    /** 여기서 바꿀 수 있는 배와, 쓰던 배를 넘기고 더 낼 돈. 지금 타는 배는 빠진다. */
    ships: z.array(z.object({ id: shipIdSchema, cost: count })),
    /** 이 항구 물감의 값. 이미 샀거나 큰 배를 사기 전이면 null. */
    dye: count.nullable(),
    /** 주점에서 기다리는 선원. fee: 내야 할 돈(한 번 태웠으면 0), swap: 태우면 내릴 같은 직책의 선원. */
    guest: z.object({ id: crewIdSchema, /** 들려준 사연의 수. 앞 선장에게 들려준 것도 센다. */ tale: count, fee: count, swap: crewIdSchema.nullable() }).nullable(),
    /** 한턱의 값. 태운 선원이 없거나 이미 냈거나 모두 신났으면 null. */
    treat: count.nullable(),
    /** 이 항구를 맡은 세력과 지금 단계. 등급 1에서는 null. */
    owner: z.object({ id: factionSchema, standing: standingSchema }).nullable(),
    repairCost: count,
    offers: z.array(jobSchema),
    errand: jobSchema.nullable(),
    canHear: z.boolean(),
    /** supply: 이 길에 드는 보급. */
    departs: z.array(z.object({ to: id, ms, tailwindMs: ms, supply: count })),
    /** 여기서 탐사를 떠날 때의 길이. 먼 바다의 항구가 아니거나 못 찾은 섬이 없으면 null. */
    explore: z.object({ ms, tailwindMs: ms, supply: count }).nullable(),
    /** 마지막 항해의 길이와 채비, 떠날 때 빠지는 것. 두 걸음을 채운 뒤부터 있다. */
    last: z.object({
      ms, tailwindMs: ms, supply: count, ok: z.boolean(),
      needs: z.array(z.object({ k: z.enum(["near", "fog", "far", "money", "mates", "mood", "wax", "pearl", "bell", "mirror", "hull", "gun", "plate", "port", "supply", "offPort"]), n: count, max: count })),
      pays: z.object({ money: count, goods: countsSchema }),
    }).nullable(),
    /** 숨은 섬 이야기. asked: 이번 정박에 이미 들었다, done: 더 들을 것이 없다. 먼 바다의 항구가 아니면 null. */
    clue: z.object({ price: count, state: z.enum(["ask", "asked", "done"]) }).nullable(),
    /** 이 항구에 투자한 단계와 다음 값. warm: 주인과 친해 받아 준다. 등급 3 전에는 null. */
    invest: z.object({ step: count, price: count.nullable(), warm: z.boolean() }).nullable(),
    /** 여기서 사연을 털어놓을 선원과 몇째 토막(0부터). */
    tale: z.object({ crew: crewIdSchema, part: index }).nullable(),
    /** 들어오며 받은 투자의 몫. */
    share: count.nullable(),
    /** 부두에 내려 둘 수 있는 짐. 지도 밖의 항구에서만 있다. */
    drops: z.array(goodIdSchema),
  }).nullable(),
  jobs: z.array(jobSchema),
  errand: jobSchema.nullable(),
  rumors: z.array(z.object({ from: id, port: id, good: goodIdSchema, dir: z.enum(["up", "down"]), left: count, teller: id })),
  found: z.array(id),
  /** 가까운 바다에서 찾은 수. 안개 앞까지의 목표에 쓴다. */
  nearFound: count,
  codex: z.array(id),
  log: z.array(logEntrySchema),
  /** 일지에서 버려진 줄의 단골 점수. 일지가 넘친 적이 없으면 없다. */
  bonds: z.record(z.string(), count).optional(),
  /** 일지에서 빠진 방문 수. 두 번 이상은 2로 남긴다. */
  pastVisits: z.record(z.string(), count).optional(),
  fog: fogSchema,
  far: fogSchema,
  /** 먼 바다. 등급 3 전에는 모두 비어 있다. clues는 못 찾은 섬만, isles는 찾은 섬만이라 숨은 자리는 나가지 않는다. */
  marks: z.array(markSchema.nullable()),
  clues: z.array(z.object({ id, hint: hintSchema.partial() })),
  tried: z.array(cell),
  isles: z.array(z.object({ id, cell })),
  invested: z.record(z.string(), count),
  off: fogSchema,
  /** 옛 해도 조각. 등급 3 전이고 그 꿈을 고르지 않았으면 null. */
  shards: z.object({ far: count, fog: z.boolean(), kin: z.boolean(), n: count }).nullable(),
  /** 지도 밖. 등급 4 전에는 null. 못 찾은 곳은 남은 수와 ✦, 앞 선장이 이름을 적은 곳만 보낸다. */
  offmap: z.object({
    lit: z.array(cell),
    stars: z.array(cell),
    glow: glowSchema.nullable(),
    left: count,
    /** 못 찾은 곳 가운데 도감에도 없는 수. 도감의 물음표다. */
    fresh: count,
    /** 이 선장이 찾았거나 앞 선장이 이름을 적은 곳. by: 그 이름을 지은 선장. */
    places: z.array(z.object({ id, cell, found: z.boolean(), name: z.string().nullable(), by: count.nullable() })),
    /** 선장마다의 마지막 섬. */
    ends: z.array(z.object({ n: count, name: z.string() })),
  }).nullable(),
  /** 지금 이름을 지을 수 있는 곳. order: 필터 전 후보 번호. choice: 마지막 섬의 갈래. */
  naming: z.array(z.object({ at: id, order: z.array(index), choice: z.literal([0, 1, 2]).nullable(), kept: z.string().nullable() })),
  captain: z.object({
    n: count, name: z.string().nullable(), dream: dreamIdSchema.nullable(), ask: z.enum(["no", "new", "seen"]), changed: z.boolean(),
    /** 고른 꿈의 두 걸음. 꿈이 없으면 비어 있다. */
    steps: z.array(z.object({ n: count, max: count })),
    /** 약속일 때만: 선원마다 함께한 항해. port는 내려서 기다리는 항구이고, 가 본 항구일 때만 있다. 태운 적도 없고 어디 있는지도 모르는 선원은 없다. */
    sailed: z.array(z.object({ crew: crewIdSchema, n: count, aboard: z.boolean(), port: id.nullable() })),
    /** 붉은 돛이고 첫 걸음을 채웠을 때만. left: 못 이긴 선장이 남은 해역, blocked: 보통 현상금을 맡아 수배가 붙지 않는다. */
    wanted: z.object({ left: z.array(regionSchema), blocked: z.boolean() }).nullable(),
    /** 이 선장이 지은 이름. 등급 4 전에는 자리(cell)가 없다. */
    names: z.array(namedSchema),
    /** 꿈을 이뤘으면 지금 은퇴할 때의 기록. */
    me: pastSchema.nullable(),
    past: z.array(pastSchema),
  }),
  tip: z.string().nullable(),
  /** 첫 정박에서 권하는 장사. 살(이미 샀으면 실은) 물건과 팔 항구만 알리고 값은 보내지 않는다. */
  lead: z.object({ good: goodIdSchema, to: id }).nullable(),
  /** asking 먼저, 그다음 최근에 끝난 순. */
  notices: z.array(z.object({ agentId: id, title: z.string().nullable(), kind: z.enum(["done", "asking"]) })),
  problem: problemSchema.nullable(),
  /** 저장을 지키느라 아무 행동도 받지 않는다. 그럴 때만 있다. */
  readOnly: z.literal(true).optional(),
});
export type View = z.infer<typeof viewSchema>;
