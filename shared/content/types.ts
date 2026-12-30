import type { ROLES } from "../game/rules";
import type { Faction, FoeId, FoeMove, Gift, GoodId, PortId, Size } from "../schema";

export type OutcomeRule = {
  /** 한 선택 안에서 합이 1이다. */
  chance: number;
  money?: Size;
  goods?: { good: GoodId | "any"; size: Size };
  hurt?: Size;
  /** 싼 짐부터 잃는다. */
  lose?: "s" | "m";
  /** 못 찾은 발견물 하나를 찾는다. */
  find?: true;
  /** 소문 하나를 듣는다. */
  rumor?: true;
  /** 숨은 섬 이야기 하나를 듣는다. */
  clue?: true;
  /** 둘레의 빈 칸까지 살핀다. 탐사의 도착에만 있다. */
  look?: true;
  /** 옆 칸(위아래와 양옆)에 못 찾은 섬이 있을 때의 결과. chance는 0이고 규칙이 고른다. */
  near?: true;
};
export type Outcome = OutcomeRule & { text: string };
export type ChoiceRule = {
  cost: { ms?: "s" | "m"; supply?: number; money?: Size };
  /** 전투가 열리는 선택이면 비어 있다. */
  outcomes: readonly OutcomeRule[];
  /** 고르면 결과 대신 이 상대와 전투가 열린다. */
  fight?: FoeId;
  /** 거저 지나치기. 화면이 맨 끝에 그린다. */
  pass?: true;
  /** 이 직책의 선원이 탔을 때만 고를 수 있다. */
  role?: (typeof ROLES)[number];
};
export type Choice = Omit<ChoiceRule, "outcomes"> & { label: string; outcomes: Outcome[] };
/** 그 해역에서만 나오는 것. 없으면 가까운 바다의 것이다. */
type Where = { region?: "fog" | "far" | "off" };
/** land: 탐사에서 찍은 칸에 닿았을 때, last: 마지막 항해의 장면(id는 last-<꿈>). 둘 다 뽑지 않는다. */
export type EventKind = "horizon" | "weather" | "drift" | "ship" | "land" | "last";
/** 셋 가운데 고른다. 옛 일지가 번호로 글을 찾으니 새 선택은 맨 뒤에 붙인다. pill은 열 자 이내. friend: 그 세력과 우호일 때만 만난다. only: 수배로만 만난다. */
export type EventText = Where & { id: string; kind: EventKind; friend?: Faction; only?: true; pill: string; text: string; choices: Choice[] };
/** dim은 가 보기 전의 이름, again은 다시 들렀을 때의 말. */
export type PortText = Where & { id: PortId; name: string; dim: string; text: string; specials: [GoodId, GoodId]; again: string[]; person: { name: string; hello: string } };
/** again은 다른 선장이 다시 찾았을 때의 글. tale: 먼 바다의 섬을 찾기 전에 부르는 별명. tail: 지도 밖의 곳에 지을 이름의 꼬리말. */
export type DiscoveryText = Where & { id: string; name: string; tale?: string; tail?: string; text: string; again: string; gift: Gift };
/** lie는 이 사람의 소문이 거짓일 확률. */
export type TellerText = { id: string; name: string; line: string; lie: number };
/** foe: 현상금(hunt)이 걸린 상대. side: 한쪽 편을 드는 의뢰. up의 항구에서만 나온다. only: 꿈이 붙이는 수배. 무작위로 채울 때는 뺀다. */
export type JobText = Where & { id: string; kind: "carry" | "fetch" | "ride" | "hunt"; foe?: FoeId; only?: true; side?: { up: Faction; down: Faction }; ask: string; thanks: string };
/** meet: 만났을 때, tell: 다음 행동의 예고, hint: 속임수의 낌새, win·lose·part: 끝났을 때의 말, bare: 짐 없이 졌을 때의 말. */
export type FoeText = { id: FoeId; name: string; meet: string; tell: Record<FoeMove, string>; hint: string; win: string; lose: string; bare: string; part: string };
/** 지도에 적을 이름의 후보. heads: 앞말, last: 마지막 장면에서 고른 것마다의 앞말, lastTail: 마지막 섬의 꼬리말. */
export type Naming = { heads: readonly string[]; last: readonly [readonly string[], readonly string[], readonly string[]]; lastTail: string };
export type Catalog = { ports: PortText[]; discoveries: DiscoveryText[]; events: EventText[]; tellers: TellerText[]; jobs: JobText[]; foes: FoeText[]; naming: Naming };

export type EventRule = Pick<EventText, "id" | "kind" | "region" | "friend" | "only"> & { choices: readonly ChoiceRule[] };
export type RuleCatalog = {
  ports: readonly Pick<PortText, "id" | "region" | "specials">[];
  discoveries: readonly Pick<DiscoveryText, "id" | "region" | "gift">[];
  events: readonly EventRule[];
  tellers: readonly Pick<TellerText, "id" | "lie">[];
  jobs: readonly Pick<JobText, "id" | "region" | "kind" | "foe" | "only" | "side">[];
  /** 구형 입항 요청에만 한국어 마지막 섬 이름을 쓴다. */
  naming: Pick<Naming, "last" | "lastTail"> & { heads: { readonly length: number } };
};
