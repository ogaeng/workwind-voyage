import type { Catalog, Choice, Outcome } from "../../shared/content/types";
import type { CatalogShape } from "../../shared/copy/shape";
import { FOE_MOVES, RULES } from "../../shared/game/rules";

export type CopyRow = { key: string; ko: string; speaker: string; surface: string; context: string };

type Visit = (key: string, text: string, speaker: string, surface: string, context: string) => string;
const BOSUN = "갑판장/bosun";
const NAME = "이름 표시";
const UI = "화면 문구";

function choiceContext(choice: Choice): string {
  const { cost: { ms, money, supply }, role, pass, fight } = choice;
  const costs = [ms && `시간 ${ms}`, money && `돈 ${money}`, supply !== undefined && `보급 ${supply}`].filter(Boolean);
  const effects = fight ? `전투 시작: ${fight}` : `결과별 효과: ${choice.outcomes.map(outcomeEffect).join(" / ")}`;
  return [costs.length ? `비용: ${costs.join(", ")}` : "비용 없음", role && `필요 직책: ${role}`, pass && "그대로 지나침", effects].filter(Boolean).join(" · ");
}

function outcomeEffect(outcome: Outcome): string {
  const { chance: _chance, text: _text, ...effects } = outcome;
  return Object.keys(effects).length ? JSON.stringify(effects) : "없음";
}

function outcomeContext(outcome: Outcome): string {
  const { chance } = outcome;
  const condition = outcome.near ? "탐사에서 바로 옆 칸에 미발견 섬이 있을 때"
    : chance === 0 && outcome.find ? "탐사에서 발견 조건을 충족했을 때" : `이 선택 안에서 확률 ${chance}`;
  return `${condition} · 효과: ${outcomeEffect(outcome)} · 지난 항해 일지에도 표시`;
}

/** 키는 허용 목록에서 만들기만 한다. 입력 키에서 객체 경로를 읽지 않는다. */
function visitCatalog(cat: Catalog, visit: Visit, replace: boolean): void {
  function field<K extends string | number>(obj: Partial<Record<K, string>>, name: K, prefix: string, speaker: string, surface: string, context: string, optional = false): void {
    const text = obj[name];
    if (optional && text === undefined) return;
    const key = `${prefix}/${name}`;
    checkText(text, key);
    const next = visit(key, text, speaker, surface, context);
    if (replace) obj[name] = next;
  }
  for (const port of cat.ports) {
    const key = `ports/${port.id}`, where = `항구 ${port.id}`;
    field(port, "name", key, NAME, "항구·해도 이름", `${where}: 방문 뒤 실명`);
    field(port, "dim", key, NAME, "항해 화면·해도·사이드바 이름", `${where}: 미방문일 때 드러나는 별칭`);
    field(port, "text", key, BOSUN, "항구 시장 본문", `${where}: 처음 들른 시장`);
    port.again.forEach((_, i) => field(port.again, i, `${key}/again`, BOSUN, "항구 시장 본문", `${where}: 다시 들를 때 도착 횟수로 고르는 ${i + 1}번째 대사`));
    field(port.person, "name", `${key}/person`, NAME, "항구 주점 얼굴 이름", `${where}: 주점에서 만나는 사람의 이름`);
    field(port.person, "hello", `${key}/person`, `항구 사람/${port.id}`, "항구 주점 본문", `${where}: 주점에서 건네는 인사`);
  }
  for (const disc of cat.discoveries) {
    const key = `discoveries/${disc.id}`, where = `발견물 ${disc.id}`;
    field(disc, "name", key, NAME, "발견 장면·일지 이름", `${where}: 발견 뒤 이름 또는 생김새`);
    field(disc, "tale", key, NAME, "탐사 단서 이름", `${where}: 먼 바다에서 찾기 전의 별명`, true);
    field(disc, "tail", key, NAME, "섬 이름 후보 꼬리말", `${where}: 앞말 뒤에 붙는 지형 이름. 완성된 이름은 최대 ${RULES.nameMax}자`, true);
    field(disc, "text", key, BOSUN, "발견 장면·도감 본문", `${where}: 처음 발견하거나 다른 선장이 다시 발견했을 때, 도감에서 발견 기록을 읽을 때`);
    field(disc, "again", key, BOSUN, "미사용 원문", `${where}: 재발견용으로 작성됐으나 현재 발견 장면과 도감은 text를 사용`);
  }
  for (const event of cat.events) {
    const key = `events/${event.id}`;
    const scene = event.kind === "last" ? "마지막 항해" : event.kind === "land" ? "탐사 도착" : "항해 사건";
    const where = [`${scene}: ${event.id}`, event.only && "수배로만 조우", event.friend && `${event.friend} 세력과 우호일 때`].filter(Boolean).join(" · ");
    field(event, "pill", key, UI, `${scene} 알약`, `${where} · 사건이 열렸을 때 · 최대 10자`);
    field(event, "text", key, BOSUN, `${scene} 본문`, `${where} · 선택 전 상황`);
    event.choices.forEach((choice, c) => {
      const choiceKey = `${key}/choices/${c}`;
      const chart = event.id === "last-chart";
      const choiceUse = chart ? `비용 없음 · ${choice.label}에 맞는 섬 이름 앞말 후보군 naming/last/${c}를 선택` : choiceContext(choice);
      field(choice, "label", choiceKey, UI, `${scene} 선택 단추`, `${where} · 선택 ${c} · ${choiceUse}`);
      choice.outcomes.forEach((outcome, o) => {
        const surface = chart ? "마지막 섬 이름 입력·항해 일지 본문" : `${scene} 결과 본문`;
        const use = chart ? `${choice.label}을 고른 뒤 이름 입력 중에 표시하고 귀항 뒤 일지에 남김. 이름을 확정하면 화면에서는 lines/namedLast로 바뀜`
          : outcomeContext(outcome);
        field(outcome, "text", `${choiceKey}/outcomes/${o}`, BOSUN, surface, `${where} · 선택 ${c} 결과 ${o} · ${use}`);
      });
    });
  }
  for (const teller of cat.tellers) {
    const key = `tellers/${teller.id}`;
    field(teller, "name", key, NAME, "주점 소문 화자 이름", `소문꾼 ${teller.id} 표시 이름`);
    field(teller, "line", key, `소문꾼/${teller.id}`, "주점 소문 본문", "소문의 내용 앞에 나오는 말. 소문이 틀릴 수도 있음");
  }
  for (const job of cat.jobs) {
    const key = `jobs/${job.id}`, speaker = `의뢰인/${job.id}`;
    const where = [`의뢰 ${job.id} (${job.kind})`, job.only && "꿈 전용 수배", job.side && `${job.side.up} 세력의 항구에서 제안`].filter(Boolean).join(" · ");
    field(job, "ask", key, speaker, "부두·의뢰 수첩 본문", `${where} · 일을 부탁할 때`);
    const completion = {
      carry: "짐을 싣고 목적지에 입항하면 자동 완료",
      fetch: "맡긴 항구에서 요청 수량의 물건을 직접 건넬 때 완료",
      ride: "손님을 태운 채 목적지에 입항하면 자동 완료",
      hunt: `맡은 현상금 상대 ${job.foe}를 이겼을 때 바다에서 즉시 보상`,
    }[job.kind];
    const surface = job.kind === "hunt" ? "전투 승리·완료 의뢰 일지 본문" : "이번 정박의 부두 보상·완료 의뢰 일지 본문";
    field(job, "thanks", key, speaker, surface, `${where} · ${completion}`);
  }
  for (const foe of cat.foes) {
    const key = `foes/${foe.id}`, where = `상대 ${foe.id}`;
    field(foe, "name", key, NAME, "전투·수배 제목", `${where}: 표시 이름`);
    field(foe, "meet", key, BOSUN, "전투 시작 본문", `${where}: 전투가 열렸을 때`);
    for (const move of FOE_MOVES) field(foe.tell, move, `${key}/tell`, BOSUN, "전투 예고 본문", `${where}: 상대가 보이는 다음 행동 ${move}`);
    field(foe, "hint", key, BOSUN, "전투 예고 본문", `${where}: 방어하는 척 속임수를 쓸 낌새`);
    for (const [end, condition] of [["win", "이겼을 때"], ["lose", "져서 짐을 뺏겼을 때"], ["bare", "졌지만 뺏긴 짐이 없을 때"], ["part", "승부 없이 헤어졌을 때"]] as const) {
      field(foe, end, key, BOSUN, "전투 결과 본문", `${where}: ${condition}`);
    }
  }
  const { naming } = cat;
  field(naming, "lastTail", "naming", NAME, "마지막 섬 이름 후보 꼬리말", `마지막 섬의 앞말 뒤에 붙음. 완성된 이름은 최대 ${RULES.nameMax}자`);
  naming.heads.forEach((_, i) => field(naming.heads, i, "naming/heads", NAME, "지도 밖 이름 후보 단추", `지형 꼬리말에 붙는 앞말 ${i}. 완성된 이름은 최대 ${RULES.nameMax}자, 이미 쓰는 이름은 제외`));
  naming.last.forEach((heads, c) => heads.forEach((_, i) => field(heads, i, `naming/last/${c}`, NAME, "마지막 섬 이름 후보 단추", `마지막 장면 선택 ${c}의 앞말 ${i}. 완성된 이름은 최대 ${RULES.nameMax}자, 이미 쓰는 이름은 제외`)));
}

function checkText(text: unknown, key: string): asserts text is string {
  if (text === undefined) throw new Error(`Missing copy key: ${key}`);
  if (typeof text !== "string") throw new Error(`Invalid copy: ${key}`);
  if (!text.trim()) throw new Error(`Blank copy: ${key}`);
}

export function catalogShapeOf(cat: Catalog): CatalogShape {
  return {
    ports: cat.ports.map(({ id, again }) => ({ id, again: again.length })),
    discoveries: cat.discoveries.map(({ id, tale, tail }) => ({ id, tale: tale !== undefined, tail: tail !== undefined })),
    events: cat.events.map(({ id, choices }) => ({ id, outcomes: choices.map(({ outcomes }) => outcomes.length) })),
    tellers: cat.tellers.map(({ id }) => id),
    jobs: cat.jobs.map(({ id }) => id),
    foes: cat.foes.map(({ id }) => id),
    naming: { heads: cat.naming.heads.length, last: cat.naming.last.map((group) => group.length) },
  };
}

export function catalogRows(cat: Catalog): CopyRow[] {
  const rows: CopyRow[] = [], seen = new Set<string>();
  visitCatalog(cat, (key, ko, speaker, surface, context) => {
    if (seen.has(key)) throw new Error(`Duplicate copy key: ${key}`);
    seen.add(key);
    rows.push({ key, ko, speaker, surface, context });
    return ko;
  }, false);
  return rows;
}

export function withCatalogText(cat: Catalog, values: ReadonlyMap<string, string>): Catalog {
  const next = structuredClone(cat), seen = new Set<string>();
  visitCatalog(next, key => {
    if (seen.has(key)) throw new Error(`Duplicate copy key: ${key}`);
    const value = values.get(key);
    checkText(value, key);
    seen.add(key);
    return value;
  }, true);
  for (const key of values.keys()) if (!seen.has(key)) throw new Error(`Unexpected copy key: ${key}`);
  return next;
}
