import { tripKo } from "../../shared/content/crew";
import { storyKo } from "../../shared/copy/story-ko";
import { RULES, TRIPS } from "../../shared/game/rules";
import type { MessageRow, Slot } from "./messages";

type Slots = Record<string, Slot>;
type Use = readonly [context: string, slots?: Slots];
const text = (example: string, meaning: string): Slot => ({ kind: "text", example, meaning });
const count = (example: number, meaning: string): Slot => ({ kind: "count", example, meaning });
const percent = (example: number, meaning: string): Slot => ({ kind: "percent", example, meaning });

const bosun = "갑판장/bosun";
const storySurface = "은퇴 이야기·일지의 지난 선장 본문";
const storyLimit = "한 후보는 한국어 두 문장·80자 이내. 패널 폭에 맞춰 줄바꿈하는 본문";
const always = "같은 자리의 구체적인 후보와도 함께 선택될 수 있음";
const otherwise = "같은 자리에서 맞는 구체적인 후보가 없을 때";
const start = { port: text("소금섬", "처음 닻을 올린 항구의 표시명") };
const elapsed = count(2, "첫 출항부터 기록 시점까지 지난 온전한 날의 수. 한국어 예: 2일. 하루 이하와 여러 날의 표기는 날짜 항목 참고");
const ship = { ship: text("쾌속선", "은퇴하기 직전까지 탄 배 종류의 표시명") };
const island = { island: text("샛별 끝섬", "그 선장이 마지막 섬에 직접 붙인 이름") };
const turns = { turns: count(5, "붉은 기함을 이길 때까지 둔 전투 수") };
const voyages = { voyages: count(83, "이 선장이 마쳐 입항한 항해 횟수") };

const chapters = [
  ["출항", [
    [`처음 배를 띄운 항구에서 출발한 회고. ${always}`, start],
    [`첫 항구의 배와 바람을 돌아봄. ${always}`, start],
    ["첫 출항 시각을 알고 은퇴 시점까지 이틀 이상 지났을 때", { ...start, elapsed }],
    ["계승한 선장이 첫 출항 시각을 알고 이틀 이상 지났을 때", { ...start, elapsed }],
  ]],
  ["배", [
    [`처음 돛단배에서 은퇴 직전의 배까지 돌아봄. ${always}`, ship],
    [`마지막으로 탄 배의 기억. ${always}`, ship],
    ["마지막 돛에 항구 물감이 칠해졌을 때", { dyePort: text("유리만", "마지막 돛에 칠한 물감이 나온 항구") }],
    ["마지막 배가 등급 4 이상일 때, 지도 밖까지 간 배의 별등"],
    ["마지막 배가 쾌속선일 때, 빠른 배와 모자 농담"],
    ["마지막 배가 상선일 때, 넓은 적재칸을 가득 채운 기억"],
    ["마지막 배가 싸움배일 때, 두꺼운 뱃전과 빨래 농담"],
  ]],
  ["함께한 사람", [
    [`기록에 선원 이름을 꺼낼 만한 후보가 없으면 갑판장이 자기 이야기를 함. ${otherwise}`],
    ["선원 기록이 하나 이상일 때", { closestCrew: text("매눈", "함께한 항해가 가장 많은 선원. 동률이면 선원 기록에서 먼저 나오는 사람") }],
    ["내린 사람까지 선원 여덟 명 모두 이 배를 거쳤을 때"],
    ["기록에 선원이 두 명 이상이고 여덟 명 미만일 때", {
      firstCrew: text("매눈", "이 선장의 선원 기록에서 첫 번째 사람"), secondCrew: text("잔별", "이 선장의 선원 기록에서 두 번째 사람"),
    }],
    ["네 토막의 사연을 다 들려준 선원이 있을 때", { teller: text("잔별", "마지막 사연을 들려준 사람 중 선원 기록에서 첫 번째 사람") }],
  ]],
  ["찾은 곳", [
    [`발견도 지도 밖에 직접 이름을 지은 곳도 없을 때의 회고. ${otherwise}`],
    ["발견한 곳이 하나 이상일 때", { firstFound: text("늦잠 여울", "처음 발견한 곳을 그 선장 때 부르던 이름") }],
    ["발견한 곳이 두 곳 이상일 때", {
      discoveries: count(2, "이 선장이 발견한 곳의 수"), lastFound: text("늦잠 여울", "마지막에 발견한 곳을 그 선장 때 부르던 이름"),
    }],
    ["발견한 곳이 열 곳 이상일 때", { discoveries: count(10, "이 선장이 발견한 곳의 수") }],
    ["마지막 섬을 빼고 직접 이름을 지은 곳이 한 곳 이상일 때", { firstName: text("늦잠 여울", "지도 밖에서 직접 지어 기록에 처음 적은 이름") }],
    ["마지막 섬을 빼고 직접 이름을 지은 곳이 두 곳 이상일 때", {
      names: count(2, "마지막 섬을 빼고 이 선장이 직접 지은 지명 수"), lastName: text("늦잠 여울", "지도 밖에서 직접 지어 기록에 마지막으로 적은 이름"),
    }],
  ]],
  ["싸움", [
    [`전투 기록으로 더 구체적인 줄을 고를 수 없을 때, 싸웠는지는 밝히지 않음. ${otherwise}`],
    ["포를 쏜 적 없다고 기록된 선장. 전투 여부를 모르는 기록에서는 쓰지 않음"],
    ["전투를 겪었다고 기록되었으나 이긴 상대가 없을 때"],
    ["이긴 상대가 있고 붉은 돛은 이기지 않았을 때"],
    ["붉은 돛은 이겼으나 선장이 이룬 꿈이 붉은 돛 격파가 아닐 때"],
    ["붉은 돛 격파의 꿈을 이뤘을 때, 세 수배 선장을 돌아봄"],
  ]],
  ["장사", [
    [`최고 보유액과 투자에 대해 구체적으로 말할 조건이 없을 때. ${otherwise}`],
    [`최고 보유액이 상단의 꿈에서 요구하는 ${RULES.dream.money}골드 이상일 때`, {
      gold: { kind: "money", example: 1_234_567, meaning: "가장 많이 보유했던 골드. 한국어는 1,234,567처럼 쉼표를 붙인 숫자를 넣음" },
    }],
    ["끝까지 투자한 항구가 하나 이상일 때", { grownPort: text("소금섬", "끝까지 투자한 항구 목록의 첫 항구") }],
    ["끝까지 투자한 항구가 세 곳 이상일 때", { ports: count(3, "끝까지 투자한 항구의 수") }],
  ]],
  ["마지막 항해", [
    [`마지막 항해에서 한 일을 특정할 조건이 없을 때. ${otherwise}`],
    ["상단의 꿈에서 장날의 첫 선택을 골라 잔칫상을 차린 결말"],
    ["상단의 꿈에서 장날의 두 번째 선택을 골라 여러 바다의 물건을 펼친 결말"],
    ["상단의 꿈에서 장날의 세 번째 선택을 골라 풍악과 춤으로 문을 연 결말"],
    ["약속의 꿈에서 첫 선택을 골라 여덟 선원과 불가에서 이야기한 결말"],
    ["약속의 꿈에서 두 번째 선택을 골라 여덟 선원과 국을 끓인 결말"],
    ["약속의 꿈에서 세 번째 선택을 골라 여덟 선원과 모래밭을 걸은 결말"],
    ["붉은 기함에 이긴 꿈이 끝났고, 전투 수를 알며 부선장에게 맡기지 않았을 때. 갑판장이 직접 지휘한 선장님을 언급", turns],
    ["붉은 기함에 이긴 꿈이 끝났고, 전투 수를 알며 부선장에게 지휘를 맡겼을 때. 갑판장이 지켜본 선장님을 언급", turns],
    ["새 이름 적기의 꿈에서 첫 선택을 골라 누워 하늘을 보고, 마지막 섬 이름을 남겼을 때", island],
    ["새 이름 적기의 꿈에서 두 번째 선택을 골라 모닥불에 둘러앉고, 마지막 섬 이름을 남겼을 때", island],
    ["새 이름 적기의 꿈에서 세 번째 선택을 골라 지나온 뱃길을 되짚고, 마지막 섬 이름을 남겼을 때", island],
  ]],
  ["맺는말", [
    [`키를 넘기며 다음 선장에게 남기는 인사. ${always}`, voyages],
    [`일지를 덮고 다음 장을 부탁하는 인사. ${always}`, voyages],
    ["다음 선장과 함께 갈 선원을 골랐을 때", { heir: text("매눈", "은퇴하며 다음 선장에게 맡긴 선원"), ...voyages }],
    ["다음 선장과 갈 선원을 고르지 않았지만 이 선장의 선원 기록이 남아 있을 때", voyages],
    ["이 선장이 지도 밖이나 마지막 섬에 이름을 남긴 경우 후보에 듦. 다른 맺는말에 조건이 맞으면 이름이 없어도 함께 뽑힐 수 있음", voyages],
  ]],
] satisfies readonly (readonly [place: string, uses: readonly Use[]])[];

const unknownUses = {
  port: "기록의 항구 ID에 해당하는 이름을 항구 목록에서 찾지 못했을 때. 시작 항구·돛 물감의 항구·투자 항구 자리에 들어감",
  found: "선장 당시의 지명도 발견 목록의 표시명도 없을 때. 처음과 마지막에 발견한 곳 자리에 들어감",
  crew: "기록의 선원 ID에 해당하는 이름을 선원 목록에서 찾지 못했을 때. 동료나 후임과 갈 사람 자리에 들어감",
  ship: "기록의 배 ID에 해당하는 이름을 배 목록에서 찾지 못했을 때. 마지막 배 자리에 들어감",
} satisfies Record<keyof typeof storyKo.unknown, string>;

type Trip = keyof typeof TRIPS;
const tripUses: Record<Trip, readonly [crew: string, ...Use]> = {
  speed: ["잔별", "기본값 0.08·성장값 0.12, 배의 항해 속도 증가", { percent: percent(8, "배의 속도 증가율. 성장 예: 12%") }],
  supply: ["너울", "기본·성장 시 먼 항해 보급품을 각각 1개·2개 덜 쓰는 효과. 보급은 최소 한 개 필요", { supplies: count(1, "먼 항해에서 아끼는 보급품 개수. 성장 예: 2개") }],
  bounty: ["매눈", "기본 배율 1.3·성장 배율 1.5, 현상금에 적용", { percent: percent(30, "기본 현상금에서 더 받는 비율. 성장 예: 50%") }],
  scare: ["천둥", "사건이나 전투 패배에서 잃는 짐을 줄이는 효과"],
  cheer: ["모락", "선원 사기가 떨어질 때 손실을 막거나 줄이는 효과"],
  mend: ["골무", "기본·성장 시 입항 때마다 각각 선체 1점·2점을 회복", { hull: count(1, "입항할 때 고치는 선체 내구도 점수. 성장 예: 2점") }],
  price: ["짤랑", "기본값 0.04·성장값 0.07, 항구가 비싸게 사 주는 물건을 팔 때 적용", { percent: percent(4, "우대 품목의 판매가 증가율. 성장 예: 7%") }],
  pay: ["주판", "기본 배율 1.1·성장 배율 1.2, 현상금 외 의뢰 삯에 적용", { percent: percent(10, "기본 의뢰 삯에서 더 받는 비율. 성장 예: 20%") }],
};

const tripBranches = {
  scare: {
    half: "손실에 곱하는 비율이 0.5 이상일 때. 기본 재주는 0.5배, 성장 재주는 0.25배",
    little: "손실에 곱하는 비율이 0.5 미만일 때. 기본 재주는 0.5배, 성장 재주는 0.25배",
  },
  cheer: {
    less: "막을 수 있는 사기 손실이 5점 미만일 때. 기본 효과는 1점, 성장 효과는 5점",
    none: "막을 수 있는 사기 손실이 5점 이상일 때. 기본 효과는 1점, 성장 효과는 5점",
  },
} satisfies { [K in "scare" | "cheer"]: Record<keyof typeof tripKo[K], string> };

export function narrativeRows(): MessageRow[] {
  const rows: MessageRow[] = [];
  storyKo.lines.forEach((lines, slot) => {
    const [chapter, uses] = chapters[slot];
    if (uses.length !== lines.length) throw new Error(`Mismatched story/${slot} metadata`);
    lines.forEach(({ ko, particles }, i) => {
      const [condition, slots = {}] = uses[i], key = `story/${slot}/${i}`;
      const grammar = particles === undefined ? "" : ` · 한국어 조사·어미: ${Object.entries(particles).map(([name, pair]) => `${name} 뒤 ${pair.join("/")}`).join(", ")}`;
      rows.push({ key, ko, speaker: bosun, surface: slot === 7 ? "은퇴 마지막 장·일지의 지난 선장 본문" : storySurface,
        context: `${chapter} · ${condition}${grammar}`,
        source: `shared/copy/story-ko.ts · shared/content/story.ts STORY[${slot}][${i}] · shared/game/story.ts storyOf`, slots, limit: storyLimit });
    });
  });
  for (const kind of Object.keys(storyKo.unknown) as (keyof typeof storyKo.unknown)[]) {
    rows.push({ key: `story/unknown/${kind}`, ko: storyKo.unknown[kind], speaker: bosun, surface: storySurface, context: unknownUses[kind],
      source: `shared/copy/story-ko.ts unknown.${kind} · shared/game/story.ts wordsOf`, slots: {}, limit: "본문의 이름 자리에 들어가는 짧은 말. 앞뒤 조사와 결합 가능" });
  }
  for (const form of ["one", "many"] as const) {
    rows.push({ key: `story/days/${form}`, ko: storyKo.days[form], speaker: bosun, surface: storySurface,
      context: form === "one" ? "첫 출항부터의 경과 날짜가 하루 이하일 때의 표기. 출항 시각을 모르거나 이틀이 되기 전에는 현재 이 기간을 포함한 후보를 고르지 않음"
        : "첫 출항부터의 경과 날짜가 이틀 이상일 때. 지난 선장을 이어받은 후보에서는 이 말 뒤에 조사가 붙음",
      source: `shared/copy/story-ko.ts days.${form} · renderStoryKo`,
      slots: form === "one" ? {} : { days: count(2, "첫 출항부터 기록 시점까지 지난 온전한 날의 수") }, limit: "출항 이야기의 기간 자리에 넣는 짧은 표기" });
  }
  for (const id of Object.keys(tripKo) as Trip[]) {
    const copy = tripKo[id], [crew, context, slots = {}] = tripUses[id];
    const usage = {
      speaker: "화면 문구", surface: "주점·내 배의 선원 재주 줄, 주점 네 번째 사연의 성장 보상",
      source: `shared/content/crew.ts TRIP_TEXT.${id} · frame/scenes/port/crew.ts tripLine · frame/scenes/port/tales.ts 네 번째 사연`,
      slots, limit: "선원 카드에서는 14px의 짧은 설명으로, 사연 보상에서는 성장 안내 안에서 줄바꿈",
    };
    if (typeof copy === "string") {
      rows.push({ ...usage, key: `trip/${id}`, ko: copy, context: `${crew}의 항해 재주 · ${context}. 사연을 다 들으면 성장값을 사용` });
    } else {
      const branches: Readonly<Record<string, string>> = tripBranches[id as keyof typeof tripBranches];
      for (const [branch, ko] of Object.entries(copy)) {
        rows.push({ ...usage, key: `trip/${id}/${branch}`, ko, context: `${crew}의 항해 재주 · ${context}. ${branches[branch]}` });
      }
    }
  }
  return rows;
}
