import { catalogRows, type CopyRow } from "./catalog";
import { checkMessage, type MessageRow } from "./messages";
import { narrativeRows } from "./narrative";
import { uiRows } from "./ui";
import { CATALOG } from "../../shared/content";
import { DREAM_TEXT, NAMES } from "../../shared/content/captain";
import { CREW_TEXT, FACTION_TEXT, ROLE_TEXT, SKILL_TEXT, STANDING_TEXT, tripKo } from "../../shared/content/crew";
import { GUIDE, LINES, TIPS } from "../../shared/content/lines";
import { TALES } from "../../shared/content/tales";
import { DYE_TEXT, GOOD_TEXT, PART_TEXT, SHIP_TEXT } from "../../shared/content/things";
import { languageKo } from "../../shared/copy/language-ko";
import { numberForm } from "../../shared/copy/patterns";
import { storyKo } from "../../shared/copy/story-ko";
import { uiKo } from "../../shared/copy/ui-ko";
import { CREW, RULES } from "../../shared/game/rules";
import { T } from "../../shared/text";

const BOSUN = "갑판장/bosun", NAME = "이름 표시", UI = "화면 문구";

const lineUses = {
  metAgain: ["항해 갑판장 이름 옆", "같은 사건을 다시 만났을 때 종류별로 붙는 짧은 한 줄"],
  lean: ["항해 본문", "보급이 부족해 배가 느릴 때 번갈아 표시"],
  blowAt: ["항해 본문", "일바람이 불 때 해역별 반복 대사로 섞어 표시"],
  first: ["항구 시장 본문", "첫 선장이 처음 닻을 올리기 전"],
  fog: ["해역 경계 본문", "처음 안개 해역을 열었을 때"],
  blow: ["항해 본문", "일바람이 불 때 번갈아 표시"],
  calm: ["항해 본문", "일바람이 잠잠할 때 번갈아 표시"],
  depart: ["출항 본문", "갈 항구를 고르기 전에 도착 횟수에 따라 번갈아 표시"],
  full: ["항구 안내 본문", "창고가 가득 찼을 때"],
  poor: ["항구 안내 본문", "거래할 돈이 모자랄 때"],
  fixed: ["조선소 본문", "선체 수리를 마쳤을 때"],
  grade: ["조선소 본문", "처음 큰 배로 바꿨을 때"],
  errandThanks: ["입항 보상 본문", "부두 심부름을 마치고 삯을 받을 때"],
  bond2: ["항구 시장 본문", "이 항구에서 막 단골이 되었을 때"],
  bond3: ["항구 시장 본문", "이 항구에서 막 오랜 단골이 되었을 때"],
  bondAll: ["항구 환영 본문", "모든 항구에서 오랜 단골이 되었을 때"],
  idlePub: ["주점 안내 본문", "새로 들을 소문이 없을 때"],
  idlePier: ["부두 안내 본문", "새로 맡을 의뢰가 없을 때"],
  errand: ["부두 안내 본문", "작은 짐 운반 심부름을 권할 때"],
  fogBack: ["해역 경계 본문", "안개 해역에서 돌아오고 가까운 바다의 발견을 채웠을 때"],
  fogIn: ["항구 시장 안내 본문", "첫 안개 해역 항구 방문"],
  fogTrip: ["출항 본문", "안개 해역으로 처음 출항하기 전 보급 안내"],
  fight: ["전투 본문", "처음 싸우는 선장에게 다음 행동 예고를 읽는 법을 안내"],
  again: ["전투 본문", "처음 싸울 때 같은 수를 연달아 쓰는 불이익을 안내"],
  mateAlone: ["전투 본문", "도울 선원이 없는 첫 싸움에서 부선장 지휘를 안내"],
  mate: ["전투 본문", "도울 선원이 있는 첫 싸움에서 부선장이 선원 재주를 쓰지 않음을 안내"],
  fogYard: ["조선소 본문", "안개 해역 조선소의 새 부품 안내"],
  hunt: ["부두 안내 본문", "현상금 의뢰를 맡았을 때"],
  fled: ["전투 결과 본문", "현상금 상대를 놓쳐 의뢰가 남았을 때"],
  redCannon: ["전투 보상 본문", "붉은 포 부품을 처음 얻었을 때"],
  crewOpen: ["주점 선원 본문", "큰 배로 바꿔 선원을 태울 수 있을 때"],
  crewFirst: ["주점 선원 안내 본문", "처음 선원을 태울 때 같은 직책 교체 안내"],
  skill: ["전투 본문", "선원 재주를 쓸 수 있을 때 사용 횟수와 차례를 안내"],
  moodLow: ["주점 선원 본문", "사기를 잃어 선원 재주를 못 쓸 때"],
  treat: ["주점 선원 본문", "한턱낸 뒤 도착 횟수에 따라 번갈아 표시"],
  shipOpen: ["조선소 본문", "배를 바꿀 때 헌 배 값과 기존 부품 이전을 안내"],
  shipNew: ["조선소 본문", "배를 바꾼 뒤"],
  dyeOpen: ["조선소 본문", "돛 물감 구매 전, 성능에는 영향이 없다는 안내"],
  dyeNew: ["조선소 본문", "이번 입항에서 돛에 물감을 새로 입힌 뒤"],
  repOpen: ["부두 세력 본문", "항구 주인 세력의 평판이 아직 중립일 때"],
  warm: ["부두 세력 본문", "세력이 우호적이고 장사와 부품에 이익이 생겼을 때"],
  hostile: ["부두 세력 본문", "적대적 세력이 의뢰를 막을 때"],
  side: ["부두 의뢰 안내 본문", "한 세력의 평판을 얻고 다른 세력의 평판을 잃는 의뢰"],
  redWarm: ["부두 세력 본문", "붉은 돛과 우호 관계가 되었을 때"],
  farShip: ["조선소 본문", "먼 바다로 나갈 수 있는 배를 안내"],
  grade3: ["조선소 본문", "먼 바다용 배로 바꾼 뒤"],
  far: ["해역 경계 본문", "처음 먼 바다를 열었을 때"],
  farIn: ["항구 시장 안내 본문", "첫 먼 바다 항구 방문"],
  farTrip: ["출항 본문", "먼 바다로 처음 출항하기 전 보급 안내"],
  clueOpen: ["주점 단서 본문", "값을 내고 먼 바다 섬 단서를 들을 수 있을 때"],
  clueRest: ["주점 단서 본문", "이미 이번 방문에서 섬 단서를 들었을 때"],
  clueAll: ["주점 단서 본문", "더 들을 단서는 없지만 남은 섬이 있을 때"],
  clueDone: ["주점 단서 본문", "먼 바다의 숨은 섬을 모두 찾았을 때"],
  pick: ["먼 바다 해도 탐사 본문", "들은 단서로 탐사할 칸을 고르기 전"],
  guess: ["먼 바다 해도 탐사 본문", "들은 단서 없이 탐사할 칸을 고르기 전"],
  farFirst: ["먼 바다 탐사 결과 본문", "숨은 섬을 처음 찾았을 때"],
  farAll: ["먼 바다 탐사 결과 본문", "숨은 섬을 모두 찾았을 때"],
  investOpen: ["항구 투자 본문", "투자 가능한 항구에서 효과를 소개"],
  investHostile: ["항구 투자 본문", "세력이 적대적이라 투자할 수 없을 때"],
  investCold: ["항구 투자 본문", "세력이 아직 반겨 주지 않아 투자할 수 없을 때"],
  invest: ["항구 투자 본문", "투자 단계별로 시장·시설·배당이 바뀌는 효과"],
  dividend: ["입항 보상 본문", "끝까지 투자한 항구에서 배당을 받을 때"],
  taleOpen: ["주점 사연 안내 본문", "선원의 사연을 듣기 전, 선원 얼굴과 별개로 표시"],
  taleAll: ["주점 사연 결과 본문", "네 번째 사연을 다 듣고 선원의 재주가 자랐을 때"],
  dreamAsk: ["꿈 고르기 본문", "처음 꿈을 고르도록 권할 때"],
  dreamSet: ["꿈 고르기 본문", "꿈을 정한 직후"],
  step1: ["꿈 진행 본문", "꿈의 첫걸음을 마쳤을 때"],
  step2: ["꿈 진행 본문", "꿈의 둘째 걸음을 마치고 마지막 항해 준비를 시작할 때"],
  lastReady: ["마지막 항해 출항 본문", "채비가 다 끝났을 때"],
  fleetWon: ["마지막 항해 결과 본문", "기함을 이기고 전투 결과를 본 뒤"],
  lastLost: ["마지막 항해 결과 본문", "기함을 꺾지 못해 다시 채비할 때"],
  fogAgain: ["해역 경계 본문", "계승 뒤 안개 해역이 다시 열렸을 때"],
  farAgain: ["해역 경계 본문", "계승 뒤 먼 바다가 다시 열렸을 때"],
  shard: ["해도 조각 알림 본문", "새 해도 조각을 얻었을 때 누적 개수 1·2·3 순"],
  offShip: ["조선소 본문", "해도를 완성한 뒤 지도 밖으로 갈 배를 안내"],
  grade4: ["조선소 본문", "지도 밖으로 갈 배로 바꿨을 때"],
  off: ["해역 경계 본문", "처음 지도 밖을 열었을 때"],
  offAgain: ["해역 경계 본문", "계승 뒤 지도 밖을 열고 물려받은 지명이 있을 때"],
  offAgainBare: ["해역 경계 본문", "계승 뒤 지도 밖을 열었으나 물려받은 지명이 없을 때"],
  offIn: ["항구 시장 안내 본문", "지도 밖 첫 항구 방문"],
  offTrip: ["출항 본문", "지도 밖으로 처음 출항하기 전 보급 안내"],
  offPick: ["지도 밖 해도 탐사 본문", "탐사할 빈칸을 고르기 전"],
  offFirst: ["지도 밖 탐사 결과 본문", "지도 밖의 곳을 처음 찾았을 때"],
  offKept: ["지도 밖 탐사 결과 본문", "앞선 선장이 이름 붙인 곳을 다시 찾았을 때"],
  offAll: ["지도 밖 탐사 결과 본문", "지도 밖의 숨은 곳을 모두 찾았을 때"],
  named: ["지도 밖 탐사 결과 본문", "막 적어 넣은 지명이 첫째·둘째·셋째일 때 차례대로"],
  namedLast: ["마지막 항해 결과 본문", "마지막 섬에 이름을 확정한 뒤"],
  dropped: ["항구 안내 본문", "창고의 짐을 부두에 내려둔 뒤"],
  wantedBlocked: ["부두 수배 본문", "다른 현상금 의뢰를 맡고 있어 꿈 전용 수배를 받을 수 없을 때"],
} satisfies Record<keyof typeof LINES, readonly [surface: string, context: string]>;

const tipUses = {
  buy: "첫 교역을 위해 싼 특산을 살 차례", depart: "첫 짐을 실은 뒤 출항할 차례",
  event: "처음 항해 사건이 열려 선택할 차례", enter: "첫 항해에서 도착해 입항할 차례",
  sell: "첫 입항 뒤 비싸게 팔리는 물건을 팔 차례", pier: "부두 의뢰를 처음 살필 차례",
  rumor: "주점 소문을 처음 알아볼 차례", yard: "처음 조선소 부품을 알아볼 차례",
} satisfies Record<string, string>;

export function sourceRows(): CopyRow[] {
  const rows = catalogRows(CATALOG), keys = new Set(rows.map(({ key }) => key));
  function add(key: string, ko: string, speaker: string, surface: string, context: string): void {
    if (keys.has(key)) throw new Error(`Duplicate copy key: ${key}`);
    if (!ko.trim()) throw new Error(`Blank copy: ${key}`);
    keys.add(key);
    rows.push({ key, ko, speaker, surface, context });
  }
  for (const [id, dream] of Object.entries(DREAM_TEXT)) {
    const key = `dream/${id}`;
    add(`${key}/name`, dream.name, NAME, "꿈 선택 단추·선장 기록 이름", `꿈 ${id}의 제목`);
    add(`${key}/line`, dream.line, UI, "꿈 선택 단추 소개", `꿈 ${id}를 고르기 전 한 줄 소개`);
    dream.steps.forEach((ko, i) => add(`${key}/steps/${i}`, ko, UI, "꿈 진행 목록", `꿈 ${id}의 ${i + 1}번째 걸음. 마지막 걸음은 출항 채비`));
    add(`${key}/last`, dream.last, NAME, "마지막 항해 제목·일지 이름", `꿈 ${id}의 마지막 항해를 출항 전후와 옛 일지에서 부르는 이름`);
    add(`${key}/done`, dream.done, BOSUN, "꿈 완료 본문", `꿈 ${id}를 이룬 뒤 계승을 제안할 때`);
    add(`${key}/next`, dream.next, BOSUN, "항구 시장 본문", `꿈 ${id}를 이룬 선장의 후임이 첫 닻을 올리기 전`);
  }
  NAMES.forEach((ko, i) => add(`names/${i}`, ko, NAME, "선장 이름 후보 단추", `선장 후보 ${i}. 최대 ${RULES.nameMax}자, 성별을 드러내지 않음. 현재와 지난 선장이 쓰는 이름은 후보에서 제외하고 섞어서 세 개씩 표시`));
  for (const [id, ko] of Object.entries(ROLE_TEXT)) add(`role/${id}`, ko, NAME, "선원 직책 표지", `직책 ${id}의 짧은 이름. 직책마다 한 명만 승선`);
  for (const [id, crew] of Object.entries(CREW_TEXT)) {
    const key = `crew/${id}`, actor = `선원/${id}`;
    add(`${key}/name`, crew.name, NAME, "선원 카드·사연 이름", `선원 ${id}의 고유 이름`);
    add(`${key}/who`, crew.who, UI, "주점 선원 카드 소개", `선원 ${id}의 한 줄 소개`);
    add(`${key}/hello`, crew.hello, actor, "주점 선원 인사 본문", "처음 만나 승선을 권할 때");
    add(`${key}/back`, crew.back, actor, "주점 선원 인사 본문", "배에서 내린 뒤 주점에서 다시 만나 승선을 권할 때");
    crew.aboard.forEach((ko, i) => add(`${key}/aboard/${i}`, ko, actor, "주점 선원 본문", `이미 배에 탄 선원이 주점에서 번갈아 하는 말 ${i + 1}`));
  }
  for (const [id, ko] of Object.entries(SKILL_TEXT)) add(`skill/${id}`, ko, UI, "전투 재주 단추의 보조 문구", `재주 ${id}를 썼을 때의 효과`);
  for (const [id, { name, line }] of Object.entries(FACTION_TEXT)) {
    add(`faction/${id}/name`, name, NAME, "세력 표지·의뢰 이름", `세력 ${id}의 표시 이름`);
    add(`faction/${id}/line`, line, BOSUN, "부두 세력 본문", `항구를 소유한 세력 ${id}의 기본 설명`);
  }
  for (const [id, ko] of Object.entries(STANDING_TEXT)) add(`standing/${id}`, ko, UI, "부두 세력 상태 표지", `관계 ${id}의 짧은 표시`);
  for (const id of Object.keys(TALES) as (keyof typeof TALES)[]) {
    const { home, keep, trip } = CREW[id];
    const conditions = [
      `어느 항구의 주점이든 가능 · ${RULES.tale.money}골드`,
      `안개 해역 항구 주점 · ${keep} 최대 ${RULES.event.goods.m}개, 빈 적재 칸만큼 받음`,
      `${home} 세력 항구 주점 · 등급 3 이상이고 남은 숨은 섬 단서가 있으면 하나 받음. 아니면 ${RULES.tale.late}골드`,
      `먼 바다 항구 주점 · 항해 재주 ${trip} 성장, 별도 물품이나 돈 보상 없음`,
    ];
    TALES[id].forEach(({ title, said }, p) => {
      const key = `tales/${id}/${p}`;
      const context = `선원 ${id}의 사연 ${p + 1}번째 토막 · 등급 2 이상, 승선 중 함께한 항해 ${RULES.tale.at[p]}회 이상, 한 정박에 한 토막 · ${conditions[p]} · 들은 선원의 사기가 가득 참`;
      add(`${key}/title`, title, NAME, "주점 사연·일지 제목", context);
      said.forEach((ko, i) => add(`${key}/said/${i}`, ko, `선원/${id}`, "주점 사연 본문", `${context} · 대사 ${i + 1}`));
    });
  }
  for (const [id, ko] of Object.entries(TIPS)) add(`tips/${id}`, ko, BOSUN, id === "event" || id === "enter" ? "항해 길잡이 본문" : "항구 길잡이 본문", tipUses[id as keyof typeof tipUses]);
  for (const { id, title, text, grade } of GUIDE) {
    const context = `일지의 하는 법 · ${grade === undefined ? "모든 등급" : `등급 ${grade}부터${id === "omen" || id === "again" || id === "mate" ? " 또는 전투 경험이 있을 때" : ""}`}`;
    add(`guide/${id}/title`, title, UI, "일지 길잡이 제목", context);
    add(`guide/${id}/text`, text, BOSUN, "일지 길잡이 본문", context);
  }
  function addLine(key: string, value: string | readonly string[] | Readonly<Record<string, string | readonly string[]>>, surface: string, context: string): void {
    if (typeof value === "string") add(key, value, BOSUN, surface, context);
    else if (Array.isArray(value)) value.forEach((ko, i) => add(`${key}/${i}`, ko, BOSUN, surface, `${context} · 순서 ${i + 1}`));
    else for (const [id, child] of Object.entries(value)) addLine(`${key}/${id}`, child, surface, `${context} · ${id}`);
  }
  for (const id of Object.keys(LINES) as (keyof typeof LINES)[]) addLine(`lines/${id}`, LINES[id], ...lineUses[id]);
  for (const [prefix, texts, scene, context] of [
    ["ship", SHIP_TEXT, "조선소 배", "배 교체 카드에 쓰는 배 종류"],
    ["dye", DYE_TEXT, "조선소 돛 물감", "물감을 파는 항구 ID에 대응하는 무늬. 겉모습만 바뀜"],
    ["good", GOOD_TEXT, "시장 교역품", "시장·창고·의뢰에 쓰는 교역품"],
    ["part", PART_TEXT, "조선소 부품", "조선소 장착·창고·전투 보상에 쓰는 부품"],
  ] as const) for (const [id, { name, line }] of Object.entries(texts)) {
    add(`${prefix}/${id}/name`, name, NAME, `${scene} 이름`, `${context} ${id}의 표시 이름`);
    add(`${prefix}/${id}/line`, line, BOSUN, `${scene} 소개 본문`, `${context} ${id}의 한 줄 설명`);
  }
  return rows;
}

/** 검수 메타데이터와 별도로 실제 한국어 원문을 읽는다. */
function runtimeMessages(): Map<string, string> {
  const patterns = new Map<string, string>();
  function add(key: string, ko: string): void {
    if (patterns.has(key)) throw new Error(`Duplicate runtime copy key: ${key}`);
    patterns.set(key, ko);
  }
  function visit(key: string, value: unknown): void {
    if (typeof value === "string") {
      // 빈 첫 칸은 단골 표시가 없는 상태다. 나머지 칸의 번호는 유지한다.
      if (key !== "ui/port/bond/0" || value !== "") add(key, value);
    } else if (value !== null && typeof value === "object") {
      for (const [name, child] of Object.entries(value)) visit(`${key}/${name}`, child);
    }
  }

  visit("ui", T);
  visit("ui", uiKo);
  for (const [key, ko] of Object.entries(languageKo)) add(`ui/language/${key}`, ko);
  const { lines, ...story } = storyKo;
  lines.forEach((candidates, slot) => {
    candidates.forEach(({ ko }, index) => add(`story/${slot}/${index}`, ko));
  });
  visit("story", story);
  visit("trip", tripKo);
  return patterns;
}

const countExamples = [0, 1, 2, 1001];
const countContext = (rule: Parameters<typeof numberForm>[1]): string =>
  countExamples.map((n) => `${n}=${numberForm(n, rule)}`).join(", ");
const forms = `en ${countContext("one-other")} / ko·zh-Hans·zh-Hant ${countContext("other")}`;

export function messageRows(staticRows: readonly CopyRow[] = sourceRows()): MessageRow[] {
  const keys = new Set(staticRows.map(({ key }) => key));
  const expected = runtimeMessages();
  const rows = [...uiRows(), ...narrativeRows()];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (keys.has(row.key)) throw new Error(`Duplicate copy key: ${row.key}`);
    keys.add(row.key);
    const pattern = expected.get(row.key);
    if (pattern === undefined) throw new Error(`Unexpected copy key: ${row.key}`);
    if (row.ko !== pattern) throw new Error(`Mismatched Korean copy: ${row.key}`);
    checkMessage(row, pattern);
    expected.delete(row.key);
    const counts: string[] = [];
    for (const [name, { kind, meaning, example }] of Object.entries(row.slots)) {
      if (kind === "count") counts.push(`{${name}} ${meaning}: 값 예 ${example}`);
    }
    if (counts.length > 0) rows[i] = {
      ...row,
      context: `${row.context} · ${counts.join(" / ")} · 수량형 검수 기준(${forms})`,
    };
  }
  for (const key of expected.keys()) throw new Error(`Missing copy key: ${key}`);
  return rows;
}

