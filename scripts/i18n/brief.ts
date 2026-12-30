import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DISCOVERIES } from "../../shared/content/discoveries";
import { DREAM_EVENTS, DREAM_FOES, DREAM_JOBS } from "../../shared/content/dreams";
import { EVENTS } from "../../shared/content/events";
import { FAR_DISCOVERIES, FAR_EVENTS, FAR_FOES, FAR_JOBS, FAR_PORTS } from "../../shared/content/far";
import { FOES_TEXT, FOG_DISCOVERIES, FOG_EVENTS, FOG_JOBS, FOG_PORTS } from "../../shared/content/fog";
import { OFF_DISCOVERIES, OFF_EVENTS, OFF_JOBS, OFF_PORTS } from "../../shared/content/off";
import { JOBS, TELLERS } from "../../shared/content/people";
import { PORTS } from "../../shared/content/ports";
import type { Outcome } from "../../shared/content/types";
import { RULES } from "../../shared/game/rules";
import type { Gift } from "../../shared/schema";
import type { CopyRow } from "./catalog";
import type { MessageRow } from "./messages";
import { messageRows, sourceRows } from "./source";

export type BriefRow = MessageRow & {
  batch: string;
  pilot: boolean;
  related: string[];
  concepts: string[];
  sourceHash: string;
};

type Concept = readonly [id: string, meaning: string, distinction: string];

const batches = {
  world: "ports discoveries jobs tellers",
  events: "events",
  people: "crew tales role skill faction standing foes trip",
  goods: "part dye good ship",
  guide: "guide tips lines",
  legacy: "dream names naming story",
  ui: "ui",
};
const batchByRoot = new Map(Object.entries(batches).flatMap(([batch, roots]) => roots.split(" ").map((root) => [root, batch] as const)));

const pilotKeys = new Set(`
ui/appName ui/openVoyage ui/openVoyageTab ui/ship/first ui/port/bosun lines/first lines/blow/0 lines/calm/0 tips/depart
ports/salt/name ports/salt/dim ports/salt/text ports/salt/person/name ports/salt/person/hello
ports/dark/name ports/dark/dim ports/cloud/name ports/cloud/dim ports/dawnstep/name ports/dawnstep/dim
crew/star/name crew/star/hello crew/gull/name crew/gull/hello crew/scope/name crew/scope/hello crew/boom/name crew/boom/hello
crew/ladle/name crew/ladle/hello crew/needle/name crew/needle/hello crew/coin/name crew/coin/hello crew/ledger/name crew/ledger/hello
tales/star/0/title tales/star/0/said/0 tales/star/0/said/1 tales/gull/0/title tales/gull/0/said/0 tales/gull/0/said/1
tales/ledger/0/title tales/ledger/0/said/0 tales/ledger/0/said/1 trip/supply trip/bounty
good/salt/name ui/money ui/credit ui/port/buy ui/port/sell ui/port/supply ui/port/owned ui/port/pieces ui/port/all ui/port/quantity
ui/port/deal/gain ui/port/warnSome/at ui/port/need/short ui/port/tradeLabel/priced ui/port/tradeLabel/unpriced ui/port/tailwind/immediate ui/port/tailwind/minutes
jobs/g-feast/ask jobs/g-feast/thanks ui/jobs/give ui/jobs/reward
events/x-land/choices/2/outcomes/3/text events/o-land/choices/0/outcomes/0/text discoveries/nap/tale discoveries/nap/name ui/tag/longer ui/tag/odds/findHigh ui/isles/cellLabel
events/last-fleet/pill events/last-fleet/text events/last-fleet/choices/0/label foes/redfox/name foes/redfox/tell/brace foes/redfox/hint
ui/fight/move/iron ui/fight/move/slip ui/fight/side/hull ui/fight/damage ui/fight/loss ui/fight/repair ui/fight/gain ui/fight/skill ui/fight/skillLabel ui/fight/turn
names/0 names/1 names/2 naming/heads/0 discoveries/rapids/tail naming/last/0/0 naming/last/1/0 naming/last/2/0 naming/lastTail lines/namedLast
dream/chart/name dream/chart/done story/0/2 story/2/3 story/5/1 story/6/8 story/6/9 story/6/10 story/6/11 story/7/2 story/days/one story/days/many
ui/label/sailing ui/label/somePort ui/label/arrived ui/label/fighting ui/label/docked ui/label/offPort
ui/notice/asking/more ui/notice/waiting/only ui/notice/done/more ui/notice/anonymous ui/notice/confirm
ui/buttons/goto ui/buttons/reopen ui/buttons/saver ui/problem/newer ui/problem/offline ui/chart/exitFrom ui/chart/exit/fog ui/chart/exitLabel
`.trim().split(/\s+/));
const pilotEvent = /^events\/(h-smoke|last-chart)\//;

const catalogCollections = [
  ["ports", "ports", "PORTS", PORTS], ["ports", "fog", "FOG_PORTS", FOG_PORTS], ["ports", "far", "FAR_PORTS", FAR_PORTS], ["ports", "off", "OFF_PORTS", OFF_PORTS],
  ["discoveries", "discoveries", "DISCOVERIES", DISCOVERIES], ["discoveries", "fog", "FOG_DISCOVERIES", FOG_DISCOVERIES], ["discoveries", "far", "FAR_DISCOVERIES", FAR_DISCOVERIES], ["discoveries", "off", "OFF_DISCOVERIES", OFF_DISCOVERIES],
  ["events", "events", "EVENTS", EVENTS], ["events", "fog", "FOG_EVENTS", FOG_EVENTS], ["events", "far", "FAR_EVENTS", FAR_EVENTS], ["events", "off", "OFF_EVENTS", OFF_EVENTS], ["events", "dreams", "DREAM_EVENTS", DREAM_EVENTS],
  ["jobs", "people", "JOBS", JOBS], ["jobs", "fog", "FOG_JOBS", FOG_JOBS], ["jobs", "far", "FAR_JOBS", FAR_JOBS], ["jobs", "off", "OFF_JOBS", OFF_JOBS], ["jobs", "dreams", "DREAM_JOBS", DREAM_JOBS],
  ["foes", "fog", "FOES_TEXT", FOES_TEXT], ["foes", "far", "FAR_FOES", FAR_FOES], ["foes", "dreams", "DREAM_FOES", DREAM_FOES], ["tellers", "people", "TELLERS", TELLERS],
] as const;
const originByEntity = new Map<string, string>();
for (const [root, file, symbol, items] of catalogCollections) {
  for (const { id } of items) originByEntity.set(`${root}/${id}`, `shared/content/${file}.ts ${symbol}[${id}]`);
}
const originByRoot = new Map(Object.entries({
  dream: "captain.ts DREAM_TEXT", names: "captain.ts NAMES", naming: "off.ts NAMING",
  crew: "crew.ts CREW_TEXT", role: "crew.ts ROLE_TEXT", skill: "crew.ts SKILL_TEXT", faction: "crew.ts FACTION_TEXT", standing: "crew.ts STANDING_TEXT",
  tales: "tales.ts TALES", guide: "lines.ts GUIDE", tips: "lines.ts TIPS", lines: "lines.ts LINES",
  ship: "things.ts SHIP_TEXT", dye: "things.ts DYE_TEXT", good: "things.ts GOOD_TEXT", part: "things.ts PART_TEXT",
}));

function staticLimit(key: string, surface: string): string {
  if (key.startsWith("names/")) return `세 칸 이름 후보 단추. 선장 이름은 최대 ${RULES.nameMax}자`;
  if (/^(naming\/|discoveries\/[^/]+\/tail$)/.test(key)) return `세 칸 지명 후보 단추에 조합해 넣는 조각. 완성 이름은 최대 ${RULES.nameMax}자`;
  if (/^ports\/[^/]+\/(name|dim)$/.test(key)) return "해도 항구 단추는 84px 폭. 사이드바에서는 한 줄 표시. 화면 약칭과 읽기 전체 이름을 구별";
  if (/^events\/[^/]+\/pill$/.test(key)) return "알약 한 줄. 한국어 원문은 10자 이내이며 다른 언어는 실제 폭을 검사. Orca 상태 문구는 64자 이내";
  if (/^events\/[^/]+\/choices\/\d+\/label$/.test(key)) return "항해 선택 단추. 비용·위험·보상 표지는 문구와 별도로 붙임";
  if (/^good\/[^/]+\/name$/.test(key)) return "시장 그림 44px과 거래 칸 각 54px 사이에 표시. 읽기 이름에서는 물건 이름을 한 번만 씀";
  if (/^crew\/[^/]+\/name$/.test(key)) return "주점·내 배의 얼굴 옆과 전투 기술 읽기 이름에 함께 사용";
  if (surface === "미사용 원문") return "현재 화면에 표시하지 않음";
  return surface.includes("본문") ? "장면이나 일지의 본문. 패널 폭에 맞춰 줄바꿈" : "화면의 짧은 제목·안내. 해당 단추나 카드 폭에서 확인";
}

function outcomeUnits(outcome: Outcome): string[] {
  const units: string[] = [];
  const { money, goods, hurt, lose } = outcome;
  if (money !== undefined) units.push(`보상 기본액 ${RULES.event.money[money]}골드 × 항해 해역 배수`);
  if (goods !== undefined) units.push(`${goods.good === "any" ? "항해 해역에서 고른 교역품" : goods.good} 최대 ${RULES.event.goods[goods.size]}개, 빈 창고 칸만큼 받음`);
  if (hurt !== undefined) units.push(`선체 피해 기본 ${RULES.event.hull[hurt]}칸, 방어 부품 적용·선체 최소 1칸 유지`);
  if (lose !== undefined) units.push(`싼 짐부터 잃음: 기본 ${RULES.event.goods[lose]}개, 선원 재주와 보유량에 따라 줄어듦`);
  return units;
}

function discoveryGift(gift: Gift): string {
  const { money, goods } = RULES.event;
  switch (gift.kind) {
    case "goods": return `교역품 ${gift.good} 최대 ${goods[gift.size]}개, 빈 창고 칸만큼 받음`;
    case "money": return `기본액 ${money[gift.size]}골드 × 항해 해역 배수`;
    case "part": return `부품 ${gift.part} 1개를 장착하지 않고 받음. 이미 보유하면 기본액 ${money.l}골드 × 항해 해역 배수로 대신 받음`;
    case "clue": return `숨은 섬 단서 1개. 들을 단서가 없으면 ${money.m * RULES.region.far.rich}골드로 대신 받음`;
  }
}

function staticRow(row: CopyRow): MessageRow {
  const [root, id] = row.key.split("/", 2);
  const entity = `${root}/${id}`;
  const origin = originByEntity.get(entity);
  const family = originByRoot.get(root);
  if (origin === undefined && family === undefined) throw new Error(`Missing copy source: ${row.key}`);
  return { ...row, source: origin === undefined ? `shared/content/${family} ${row.key.slice(root.length + 1)}` : `${origin} ${row.key.slice(entity.length + 1)}`, slots: {}, limit: staticLimit(row.key, row.surface) };
}

export function enrichBrief(staticRows: readonly CopyRow[], messages: readonly MessageRow[], conceptInput: unknown): BriefRow[] {
  const rows = staticRows.map(staticRow).concat(messages);
  const related = new Map<string, Set<string>>();
  const extra = new Map<string, string>();
  for (const { key } of rows) {
    if (related.has(key)) throw new Error(`Duplicate copy key: ${key}`);
    if (!batchByRoot.has(key.slice(0, key.indexOf("/")))) throw new Error(`Unclassified copy key: ${key}`);
    related.set(key, new Set());
  }
  function mustHave(key: string): Set<string> {
    const links = related.get(key);
    if (links === undefined) throw new Error(`Missing related copy key: ${key}`);
    return links;
  }
  function link(keys: readonly string[]): void {
    for (const key of keys) {
      const links = mustHave(key);
      for (const other of keys) if (key !== other) links.add(other);
    }
  }
  function relate(key: string, others: readonly string[]): void {
    const keys = mustHave(key);
    for (const other of others) if (key !== other) {
      mustHave(other).add(key);
      keys.add(other);
    }
  }
  function under(prefix: string): string[] {
    return rows.filter(({ key }) => key.startsWith(`${prefix}/`)).map(({ key }) => key);
  }
  for (const { key } of rows) {
    if (key.endsWith("/title") && key.startsWith("tales/")) {
      const tale = key.slice(0, -"/title".length);
      link([key, `${tale}/said/0`, `${tale}/said/1`]);
    }
  }
  for (const { id, gift } of [...DISCOVERIES, ...FOG_DISCOVERIES, ...FAR_DISCOVERIES, ...OFF_DISCOVERIES]) {
    extra.set(`discoveries/${id}/text`, `이 선장이 새로 발견했을 때 지급하는 보상: ${discoveryGift(gift)}. 도감에서 다시 읽을 때는 지급하지 않음`);
  }
  for (const job of [...JOBS, ...FOG_JOBS, ...FAR_JOBS, ...OFF_JOBS, ...DREAM_JOBS]) {
    const ask = `jobs/${job.id}/ask`, thanks = `jobs/${job.id}/thanks`;
    link([ask, thanks]);
    if (job.kind === "fetch") {
      const terms = `요청 교역품과 수량(${RULES.job.cells.join("·")}개)은 의뢰를 만들 때 정함. 돈은 골드 단위로 보상 줄에 따로 표시`;
      extra.set(ask, terms);
      extra.set(thanks, terms);
    }
  }
  for (const event of [...EVENTS, ...FOG_EVENTS, ...FAR_EVENTS, ...OFF_EVENTS, ...DREAM_EVENTS]) {
    const base = `events/${event.id}`;
    const descendants = [`${base}/pill`, `${base}/text`];
    event.choices.forEach(({ cost, outcomes }, c) => {
      const path = `${base}/choices/${c}`;
      const label = `${path}/label`;
      const branch = [label];
      const costs = [];
      if (cost.ms !== undefined) costs.push(`항해 시간 ${RULES.event.ms[cost.ms] / 60_000}분 추가`);
      if (cost.money !== undefined) costs.push(`비용 기본액 ${RULES.event.money[cost.money]}골드 × 항해 해역 배수`);
      if (cost.supply !== undefined) costs.push(`보급품 ${cost.supply}개 소비`);
      if (costs.length) extra.set(label, costs.join(" · "));
      outcomes.forEach((outcome, o) => {
        const key = `${path}/outcomes/${o}/text`;
        const facts = outcomeUnits(outcome);
        if (event.kind === "land" && event.region === "off") {
          if (outcome.find) facts.push("찍은 칸과 대각선을 포함한 둘레에서 가장 가까운 미발견 장소를 찾으면 무작위 추첨 없이 이 결과를 선택");
          facts.push("찍은 칸과 대각선을 포함한 둘레를 지도에 기록");
          if (c === 2) facts.push("남은 미발견 장소가 있으면 가장 가까운 곳의 방향 단서를 남김");
        } else if (event.kind === "land") {
          if (outcome.find) facts.push("찍은 칸에 미발견 섬이 있으면 무작위 추첨 없이 이 결과를 선택");
          if (outcome.near) facts.push("찍은 칸에는 미발견 섬이 없고 상하좌우에만 있음. 발견 결과가 아님");
        }
        if (facts.length) extra.set(key, facts.join(" · "));
        branch.push(key);
      });
      link(branch);
      descendants.push(...branch);
    });
    relate(`${base}/pill`, descendants);
    relate(`${base}/text`, descendants);
  }
  for (const [dream, first, last] of [["trade", 1, 3], ["promise", 4, 6], ["fleet", 7, 8], ["chart", 9, 11]] as const) {
    const base = `events/last-${dream}`;
    const dreamKeys = under(`dream/${dream}`);
    const scene = under(base);
    for (const key of dreamKeys) relate(key, [...dreamKeys, ...scene]);
    for (let n = first; n <= last; n++) {
      const recap = `story/6/${n}`;
      const choice = `${base}/choices/${dream === "fleet" ? 0 : n - first}`;
      relate(recap, [...dreamKeys, `${base}/pill`, `${base}/text`, ...under(choice)]);
      if (dream === "chart") relate(recap, ["lines/namedLast", "naming/lastTail", ...under(`naming/last/${n - first}`)]);
    }
  }
  relate("lines/namedLast", ["dream/chart/done", "naming/lastTail", ...under("events/last-chart")]);
  for (const key of ["ui/port/tradeLabel/priced", "ui/port/tradeLabel/unpriced"]) {
    relate(key, ["ui/port/buy", "ui/port/sell", "ui/port/supply", "ui/port/quantity", "ui/port/pieces", "ui/port/all", "ui/port/owned"]);
  }
  relate("ui/chart/exitLabel", ["ui/chart/exitFrom", ...under("ui/chart/exit")]);
  const aidMoves = under("skill").map((key) => key.replace(/^skill\//, "ui/fight/move/"));
  const crewNames = under("crew").filter((key) => key.endsWith("/name"));
  relate("ui/fight/skillLabel", ["ui/fight/skill", ...aidMoves, ...crewNames]);
  link(["ui/fight/repair", "ui/fight/gain", ...under("ui/fight/side")]);
  link(["ui/fight/damage", "ui/fight/loss", ...under("ui/fight/side")]);
  relate("ui/isles/cellLabel", ["ui/isles/bare", "ui/isles/tried", "ui/isles/near", "ui/isles/isle", "ui/offmap/blank", "ui/offmap/lit", "ui/offmap/star", "ui/offmap/kept", ...under("ui/isles/mark")]);
  link(["story/0/2", "story/days/one", "story/days/many"]);
  link(["ui/language/self", "ui/language/saved", "ui/language/unset"]);
  link(["ui/language/readFailed", "ui/language/invalid", "ui/language/retryRead", "ui/language/temporary"]);
  link(["ui/language/loadFailed", "ui/language/retryLoad"]);
  link(["ui/language/saveFailed", "ui/language/saveAgain", "ui/language/restore"]);
  link(["ui/language/conflict", "ui/language/saved", "ui/language/overwrite", "ui/language/restore"]);
  for (const key of pilotKeys) mustHave(key);

  if (!Array.isArray(conceptInput)) throw new Error("locales/brief.ko.json: 개념은 배열이어야 합니다.");
  const byKey = new Map<string, Concept[]>();
  const ids = new Set<string>();
  for (const row of conceptInput) {
    if (!Array.isArray(row) || row.length !== 4) throw new Error("locales/brief.ko.json: 잘못된 개념 행입니다.");
    const [id, meaning, distinction, keys] = row;
    if ([id, meaning, distinction].some((field) => typeof field !== "string" || !field.trim()) || !Array.isArray(keys) || !keys.length || new Set(keys).size !== keys.length) {
      throw new Error(`locales/brief.ko.json: 잘못된 개념: ${id}`);
    }
    if (ids.has(id)) throw new Error(`locales/brief.ko.json: 중복 개념: ${id}`);
    ids.add(id);
    const concept: Concept = [id, meaning, distinction];
    for (const key of keys) {
      if (typeof key !== "string" || !related.has(key)) throw new Error(`locales/brief.ko.json: ${id}: 없는 원문 키: ${key}`);
      const linked = byKey.get(key);
      if (linked === undefined) byKey.set(key, [concept]);
      else linked.push(concept);
    }
  }

  return rows.map((row) => {
    const { key, ko, speaker, surface, source, slots, limit } = row;
    const units = extra.get(key);
    // 선택의 효과는 각 결과 행에 둔다. 보상 하나가 바뀌어도 선택 문구의 승인은 유지한다.
    const context = row.context.replace(/ · 결과별 효과: .*$/, "") + (units === undefined ? "" : ` · ${units}`);
    const links = [...mustHave(key)].sort();
    const concepts = byKey.get(key)?.sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0) ?? [];
    const declarations = Object.entries(slots).map(([name, { kind, example, meaning }]) => [name, kind, example, meaning]);
    const sourceHash = createHash("sha256").update(JSON.stringify([key, ko, speaker, surface, source, context, limit, declarations, links, concepts]), "utf8").digest("hex");
    return { ...row, context, batch: batchByRoot.get(key.slice(0, key.indexOf("/")))!, pilot: pilotKeys.has(key) || pilotEvent.test(key), related: links, concepts: concepts.map(([id]) => id), sourceHash };
  });
}

export function briefRows(): BriefRow[] {
  const rows = sourceRows();
  const path = "locales/brief.ko.json";
  let concepts: unknown;
  try {
    concepts = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    throw new Error(`${path}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
  return enrichBrief(rows, messageRows(rows), concepts);
}
