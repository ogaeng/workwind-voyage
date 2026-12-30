/** 게임의 숫자 모음. 맞출 때 여기만 고친다. 시각과 길이는 밀리초, 돈은 정수다. */
export const RULES = {
  maxGapMs: 120_000, tickMs: 30_000,
  // 해역마다의 항해 길이, 드는 보급, 사건이 놓이는 자리(하나에 사건 하나). rich: 사건과 덤의 돈에 곱하는 수
  region: {
    near: { ms: 600_000, supply: 1, eventAt: [[0.3, 0.7]], rich: 1 },
    fog: { ms: 1_080_000, supply: 2, eventAt: [[0.2, 0.45], [0.55, 0.8]], rich: 1 },
    far: { ms: 1_680_000, supply: 4, eventAt: [[0.18, 0.42], [0.55, 0.8]], rich: 5 },
    off: { ms: 2_400_000, supply: 6, eventAt: [[0.12, 0.3], [0.4, 0.6], [0.7, 0.88]], rich: 7 },
  },
  tailwindMaxMs: 1_200_000, tailwindShare: 0.8,
  speedMin: 0.7, speedMax: 1.6, shortSpeed: 0.7, wornSpeed: 0.85,      // 보급 부족 / 선체가 절반 아래
  start: { money: 120, supply: 2 }, supplyPrice: 5,
  hullMax: 10, repairPrice: 8, baseCells: 12, grade2Price: 4_000, grade3Price: 14_000, grade3Cells: 4, grade4Price: 16_000, grade4Cells: 4, // grade3Cells·grade4Cells: 그 등급에서 창고가 더 넓어지는 만큼
  special: 0.65, plain: 1, want: 1.45, step: 1.04, swing: 5, spread: 0.025, sellCap: 0.97, recover: 0.25,
  flow: { min: 0.85, max: 1.15, pull: 0.2, jitter: 0.05 },
  rumor: { up: 1.35, down: 0.75, arrivals: 5 },                        // 거짓일 확률은 전한 사람마다(평균 0.2)
  // 나르기 삯 = carryBase + carryPerCell × 칸, 찾아오기 삯 = 기본값 × 수 × fetchRate, 이웃이 아니면 × farRate, 안개를 지나는 길이면 × fogRate(길이가 1.8배라서), 먼 바다를 지나는 길이면 대신 × seaRate, 지도 밖을 지나는 길이면 대신 × offRate
  job: { carryBase: 40, carryPerCell: 25, ridePay: 80, fetchRate: 1.8, farRate: 1.6, fogRate: 1.8, seaRate: 5, offRate: 7, giftChance: 0.2, cells: [2, 3, 4] },
  jobRest: 8, jobsMax: 3, offersPerPort: 2, offerStay: 8, errand: { cells: 4, pay: 45, supply: 1 },
  horizonShare: 0.4, repeatGap: 12,
  event: { money: { s: 25, m: 60, l: 130 }, goods: { s: 1, m: 3, l: 5 }, hull: { s: 1, m: 2, l: 4 }, ms: { s: 120_000, m: 300_000 } },
  bond: { visit: 1, job: 2, steps: [5, 12] },                            // 단골: 들른 것과 마친 의뢰의 점수
  // 전투. luck: 쇠공이 ±1 되는 확률, dodge/move/dodgeAgain: 받는 포격에 곱하는 수, again: 같은 행동을 이어서 할 때, brace: 막을 때
  fight: { turns: 8, sail: 4, crew: 4, mends: 2, mendHull: 3, mendSail: 2, heavy: 5, luck: 0.15, dodge: 0.25, move: 0.6, again: 0.5, dodgeAgain: 0.6, brace: 0.5,
    iron: 2, ironFar: 1, chain: 2, grape: 2, grapeBoard: 3,             // 포탄의 피해. ironFar: 멀 때, grapeBoard: 올라타는 상대에게
    ram: 1, foeBoard: { crew: 2, hull: 2 }, foeMend: 2,                 // ram: 우리 편 바람으로 움직일 때 선체에
    boardWin: { them: 3, me: 1 }, boardLose: { them: 1, me: 2 },        // 올라탔을 때 줄어드는 선원
    worth: { me: { hull: 3, crew: 2, sail: 1 }, them: { hull: 3.9, crew: 4, sail: 1 }, wind: 2, end: 100 }, // 부선장이 수를 견줄 때
    mateReads: 0.6, mateMendAt: 5,
    // 선원의 재주. aim: 막아도 통하는 선체 피해, salvo: 선체·돛·선원에 저마다, soup: 선원, stitch: 선체와 돛, bribe: 상대 선원, tack: 받는 포격에 곱하는 수, haul: 전리품 돈에 곱하는 수
    skill: { aim: 3, salvo: 2, soup: 3, stitch: { hull: 4, sail: 2 }, bribe: 2, tack: 0.5, haul: 1.5 },
  },
  // 선원. mood: 가장 높은 사기, start: 처음 태울 때, fee: 처음 태울 때 내는 돈, treat: 한턱의 한 사람 값, cheer: 한턱에 오르는 사기
  crew: { mood: 5, start: 3, fee: { near: 300, fog: 500, far: 500 }, treat: 30, cheer: 2 },
  // 세력. 단계는 at에서 갈린다(적대는 -60 이하, 냉랭은 -20 이하, 우호는 20 이상, 한식구는 60 이상). edge: 특산은 그만큼 싸게 사고 찾는 물건은 그만큼 비싸게 판다
  rep: { max: 100, at: { hostile: -60, cold: -20, warm: 20, kin: 60 }, edge: { hostile: -0.1, cold: 0, plain: 0, warm: 0.05, kin: 0.08 },
    job: 4, errand: 1, hunt: 6, sideUp: 10, sideDown: -8, found: 3, calm: 1 }, // calm: 냉랭이나 적대면 입항할 때마다 풀리는 만큼
  sideRate: 1.5,                                                         // 한쪽 편을 드는 의뢰의 삯

  // 탐사. 항구에서 해도의 칸 하나로 떠났다 돌아온다. at: 보통 사건의 자리, landAt: 그 칸에 닿는 자리
  explore: { ms: 1_680_000, supply: 5, at: [0.15, 0.35], landAt: 0.5 },
  // 지도 밖의 찾기. at과 landAt은 탐사와 같다
  offExplore: { ms: 2_400_000, supply: 7 },
  // 단서. price: 주점에서 듣는 값, warm: 등대지기회와 우호일 때 곱하는 수, same: 이미 듣던 섬의 다음 이야기를 듣는 확률, near: 가깝다·조금 멀다의 끝(칸), aim: 방향과 거리로 좁혀지는 칸의 수
  clue: { price: 500, warm: 0.5, same: 0.35, near: [2, 4], aim: [16, 5] },
  // 돛 물감. 겉모습만 바뀐다. 항구가 있는 해역마다 값이 다르고, 큰 배부터 판다
  dye: { near: 1_200, fog: 3_000, far: 7_000, off: 12_000 },
  // 항구 투자. share: 셋째 단계의 항구에 들를 때마다 받는 몫. 지도 밖은 투자를 받지 않는다
  invest: { price: [300, 900, 2_400], share: { near: 150, fog: 200, far: 240, off: 0 } },
  // 사연. at: 함께한 항해가 이만큼이면 다음 토막을 듣는다. money: 첫 토막의 돈, late: 단서를 못 줄 때의 돈
  tale: { at: [4, 10, 18, 28], money: 150, late: 600 },

  // 큰 꿈. money: 상단의 첫 걸음, goods: 채비로 해역마다 싣는 수, feast: 잔치 비용, sailed: 약속에서 저마다 함께할 항해, keep: 간직하던 물건마다의 수
  dream: { money: 10_000, goods: 3, feast: 6_000, sailed: 10, keep: 1 },
  // 마지막 항해. 섬 찾기처럼 떠난 항구로 돌아온다. at: 장면이 열리는 자리
  last: { ms: 1_680_000, supply: 5, at: 0.5 },
  offLast: { ms: 2_400_000, supply: 12 },                                // 지도의 끝으로 가는 마지막 항해. 보급이 모자라면 떠나지 못한다
  nameMax: 8,                                                            // 선장 이름의 글자 수

  // 지도 밖. shards: 4등급 배에 드는 조각, named: 선장마다 이름을 적는 곳, offFresh: 이름을 물려받은 곳이 0~6일 때 새로 두는 이름 없는 곳
  shards: 3, named: 3, offFresh: [4, 3, 3, 3, 2, 1, 0],
  goalFound: 4, fogFound: 6, farFound: 6, offFound: 4, logMax: 600,
} as const;
export const GOODS = {
  salt: 18, fish: 24, rope: 36, glass: 50, tea: 70, oil: 95,           // 가까운 바다
  wax: 125, bell: 165, pearl: 220, mirror: 290,                        // 안개 해역
  cotton: 370, amber: 460, sand: 590, wind: 760,                       // 먼 바다
  scale: 950, dew: 1_200,                                              // 지도 밖
} as const;
/** 가까운 바다에서 나는 여섯. 순서가 바다를 만드는 난수와 이어져 있어 바꾸지 않는다. */
export const NEAR_GOODS = ["salt", "fish", "rope", "glass", "tea", "oil"] as const;
export const FOG_GOODS = ["wax", "bell", "pearl", "mirror"] as const;
export const FAR_GOODS = ["cotton", "amber", "sand", "wind"] as const;
export const OFF_GOODS = ["scale", "dew"] as const;
/** 먼 바다의 해도에 보이는 표시: 새 떼, 소용돌이, 암초, 해초, 물안개. */
export const MARKS = ["birds", "whirl", "reef", "weed", "mist"] as const;

/** iron·chain·grape: 그 포탄의 피해에 더한다. far: 멀리서 쏜 쇠공에 더한다. */
export const PARTS = {
  "sail-plain": { slot: "sail", price: 0, speed: 0, cells: 0, guard: 0, iron: 0, chain: 0, grape: 0, far: 0, shop: false }, // 처음부터 가진 것
  "sail-patch": { slot: "sail", price: 110, speed: 0.1, cells: 0, guard: 0, iron: 0, chain: 0, grape: 0, far: 0, shop: true },
  "sail-big": { slot: "sail", price: 320, speed: 0.35, cells: -2, guard: 0, iron: 0, chain: 0, grape: 0, far: 0, shop: true },
  "sail-storm": { slot: "sail", price: 200, speed: 0.05, cells: 0, guard: 1, iron: 0, chain: 0, grape: 0, far: 0, shop: true }, // guard: 다칠 때 덜 다친다
  "sail-moon": { slot: "sail", price: 0, speed: 0.25, cells: 0, guard: 0, iron: 0, chain: 0, grape: 0, far: 0, shop: false }, // 발견물로만 얻는다
  "hold-plain": { slot: "hold", price: 0, speed: 0, cells: 0, guard: 0, iron: 0, chain: 0, grape: 0, far: 0, shop: false },
  "hold-shelf": { slot: "hold", price: 130, speed: 0, cells: 3, guard: 0, iron: 0, chain: 0, grape: 0, far: 0, shop: true },
  "hold-wide": { slot: "hold", price: 340, speed: -0.12, cells: 9, guard: 0, iron: 0, chain: 0, grape: 0, far: 0, shop: true },
  "hold-tough": { slot: "hold", price: 180, speed: -0.03, cells: 2, guard: 1, iron: 0, chain: 0, grape: 0, far: 0, shop: true },
  "hold-whale": { slot: "hold", price: 0, speed: 0, cells: 7, guard: 0, iron: 0, chain: 0, grape: 0, far: 0, shop: false },
  "plate-plain": { slot: "plate", price: 0, speed: 0, cells: 0, guard: 0, iron: 0, chain: 0, grape: 0, far: 0, shop: false }, // 여기부터 안개 해역: 선체 보강과 포
  "plate-oak": { slot: "plate", price: 600, speed: 0, cells: 0, guard: 1, iron: 0, chain: 0, grape: 0, far: 0, shop: true },
  "plate-iron": { slot: "plate", price: 1_100, speed: -0.08, cells: 0, guard: 2, iron: 0, chain: 0, grape: 0, far: 0, shop: true },
  "plate-cork": { slot: "plate", price: 800, speed: -0.03, cells: 2, guard: 1, iron: 0, chain: 0, grape: 0, far: 0, shop: true },
  "plate-shell": { slot: "plate", price: 0, speed: 0, cells: 0, guard: 2, iron: 0, chain: 0, grape: 0, far: 0, shop: false }, // 발견물로만 얻는다
  "gun-plain": { slot: "gun", price: 0, speed: 0, cells: 0, guard: 0, iron: 0, chain: 0, grape: 0, far: 0, shop: false },
  "gun-long": { slot: "gun", price: 900, speed: 0, cells: 0, guard: 0, iron: 0, chain: 0, grape: 0, far: 1, shop: true },
  "gun-chain": { slot: "gun", price: 700, speed: 0, cells: 0, guard: 0, iron: 0, chain: 1, grape: 0, far: 0, shop: true },
  "gun-swivel": { slot: "gun", price: 750, speed: 0, cells: 0, guard: 0, iron: 0, chain: 0, grape: 1, far: 0, shop: true },
  "plate-blue": { slot: "plate", price: 1_500, speed: 0, cells: 3, guard: 1, iron: 0, chain: 0, grape: 0, far: 0, shop: false }, // 여기부터 우호인 세력의 항구에서만 판다(SPECIAL)
  "gun-lamp": { slot: "gun", price: 1_400, speed: 0, cells: 0, guard: 0, iron: 0, chain: 1, grape: 0, far: 2, shop: false },
  "gun-hook": { slot: "gun", price: 1_400, speed: 0, cells: 0, guard: 0, iron: 0, chain: 0, grape: 2, far: 0, shop: false },
  "gun-red": { slot: "gun", price: 0, speed: 0, cells: 0, guard: 0, iron: 1, chain: 0, grape: 0, far: 0, shop: false }, // 붉은 돛의 전리품
  "gun-star": { slot: "gun", price: 0, speed: 0, cells: 0, guard: 0, iron: 1, chain: 0, grape: 0, far: 1, shop: false }, // 먼 바다의 발견물로만 얻는다
} as const;

/** 배의 종류. 부품과 같은 재주를 더한다. 바꿀 때 쓰던 배를 반값에 넘긴다. */
export const SHIPS = {
  plain: { price: 3_000, speed: 0, cells: 0, guard: 0, iron: 0, chain: 0, grape: 0, far: 0 },     // 처음 배. 무엇이든 고루
  trade: { price: 4_500, speed: -0.06, cells: 7, guard: 0, iron: 0, chain: 0, grape: 0, far: 0 }, // 상선: 창고
  swift: { price: 4_500, speed: 0.22, cells: -3, guard: 0, iron: 0, chain: 0, grape: 0, far: 0 }, // 쾌속선: 빠르기
  war: { price: 5_000, speed: -0.04, cells: -1, guard: 1, iron: 0, chain: 1, grape: 1, far: 1 },  // 싸움배: 내구와 포. 쇠공의 힘까지 더하면 지는 일이 없어져 뺐다
} as const;

/** 세력: 푸른 돛 상인회, 등대지기회, 붉은 돛. */
export const FACTIONS = ["blue", "lamp", "red"] as const;
/** 우호부터 그 세력의 항구에서 파는 부품. */
export const SPECIAL = { blue: "plate-blue", lamp: "gun-lamp", red: "gun-hook" } as const;

// ── 선원 ──
export const ROLES = ["pilot", "gunner", "doctor", "purser"] as const;
/** 전투에서 한 번씩 쓰는 재주. 행동 하나로 친다. */
export const SKILLS = ["tack", "slip", "aim", "salvo", "soup", "stitch", "bribe", "haul"] as const;
/** 항해 재주의 값: [없을 때, 있을 때, 사연을 다 들은 뒤]. */
export const TRIPS = {
  speed: [0, 0.08, 0.12],  // 빠르기에 더한다
  supply: [0, 1, 2],       // 항해에 드는 보급에서 뺀다(하나는 든다)
  bounty: [1, 1.3, 1.5],   // 현상금에 곱한다
  scare: [1, 0.5, 0.25],   // 잃는 짐의 수에 곱하고 올림한다
  cheer: [0, 1, 5],        // 사기가 내려갈 때 덜 내려가는 만큼
  mend: [0, 1, 2],         // 입항할 때마다 고쳐지는 선체
  price: [0, 0.04, 0.07],  // 찾는 물건을 그만큼 비싸게 판다
  pay: [1, 1.1, 1.2],      // 의뢰의 삯에 곱한다(현상금은 빼고)
} as const;
/** home: 셋째 사연을 털어놓는 곳. 그 세력의 항구다. keep: 둘째 사연 끝에 나눠 주는 물건. */
type CrewSpec = { role: (typeof ROLES)[number]; home: (typeof FACTIONS)[number]; keep: (typeof FOG_GOODS)[number]; trip: keyof typeof TRIPS; skill: (typeof SKILLS)[number] };
const crews = <K extends string>(o: Record<K, CrewSpec>): Record<K, CrewSpec> => o;
/** 직책마다 둘. 재주는 저마다 다르다. */
export const CREW = crews({
  star: { role: "pilot", home: "lamp", keep: "wax", trip: "speed", skill: "tack" },
  gull: { role: "pilot", home: "blue", keep: "pearl", trip: "supply", skill: "slip" },
  scope: { role: "gunner", home: "red", keep: "bell", trip: "bounty", skill: "aim" },
  boom: { role: "gunner", home: "lamp", keep: "wax", trip: "scare", skill: "salvo" },
  ladle: { role: "doctor", home: "red", keep: "pearl", trip: "cheer", skill: "soup" },
  needle: { role: "doctor", home: "blue", keep: "mirror", trip: "mend", skill: "stitch" },
  coin: { role: "purser", home: "blue", keep: "mirror", trip: "price", skill: "bribe" },
  ledger: { role: "purser", home: "red", keep: "bell", trip: "pay", skill: "haul" },
});

// ── 전투 ──
export const MOVES = ["iron", "chain", "grape", "close", "open", "dodge", "mend", "board"] as const;
export const FOE_MOVES = ["iron", "chain", "grape", "close", "open", "mend", "board", "heavy", "brace"] as const;
export type FoeSpec = {
  hull: number; sail: number; crew: number;
  /** 큰 포격을 막기처럼 보일 확률. */
  feint: number;
  /** 쇠공과 큰 포격에 더하는 피해. 먼 바다의 상대만 있다. */
  hit?: number;
  /** 이겼을 때 얻는 돈과, 이 상대를 잡아 달라는 의뢰의 삯. */
  loot: number; bounty: number;
  /** 다음 행동의 가중치. */
  w: Partial<Record<(typeof FOE_MOVES)[number], number>>;
  /** 세 수마다 바뀌는 버릇. 기함만 있다. */
  phases?: { w: FoeSpec["w"]; feint: number }[];
};
const foes = <K extends string>(o: Record<K, FoeSpec>): Record<K, FoeSpec> => o;
export const FOES = foes({
  smuggler: { hull: 6, sail: 4, crew: 6, feint: 0, loot: 130, bounty: 260, w: { iron: 4, chain: 2, open: 2, brace: 1, mend: 1 } },
  raider: { hull: 6, sail: 3, crew: 6, feint: 0, loot: 130, bounty: 260, w: { close: 3, grape: 3, board: 3, iron: 3 } },
  gunner: { hull: 7, sail: 3, crew: 5, feint: 0, loot: 130, bounty: 260, w: { heavy: 4, iron: 3, brace: 2, mend: 1 } },
  ghost: { hull: 7, sail: 5, crew: 7, feint: 0.3, loot: 130, bounty: 260, w: { chain: 2, iron: 3, heavy: 3, close: 2, mend: 1 } },
  red: { hull: 8, sail: 4, crew: 8, feint: 0.15, loot: 300, bounty: 520, w: { heavy: 3, iron: 3, close: 2, board: 3, brace: 1, mend: 1 } },
  shell: { hull: 9, sail: 3, crew: 6, feint: 0, hit: 1, loot: 500, bounty: 900, w: { iron: 3, heavy: 3, brace: 2, close: 2, mend: 1, grape: 1 } }, // 여기부터 먼 바다: 세게 때린다. 단단하고 느리다
  twin: { hull: 8, sail: 5, crew: 7, feint: 0.5, hit: 1, loot: 500, bounty: 900, w: { heavy: 4, iron: 3, chain: 2, open: 2, close: 2, brace: 1 } }, // 속임수가 잦다
  // 여기부터 꿈을 좇을 때만 만난다: 붉은 돛의 선장 셋과 기함
  redfox: { hull: 9, sail: 5, crew: 8, feint: 0.5, loot: 500, bounty: 900, w: { heavy: 4, iron: 3, brace: 3, chain: 2, open: 1, mend: 1 } }, // 속임수
  redhook: { hull: 9, sail: 4, crew: 10, feint: 0, loot: 500, bounty: 900, w: { close: 4, board: 5, grape: 3, iron: 2, mend: 1 } }, // 올라타기
  reddrum: { hull: 9, sail: 4, crew: 7, feint: 0, hit: 1, loot: 900, bounty: 1_600, w: { heavy: 6, iron: 2, brace: 1, close: 1, mend: 1 } }, // 큰 포격
  redflag: { hull: 9, sail: 4, crew: 9, feint: 0.5, hit: 2, loot: 3_000, bounty: 0, w: { heavy: 4, iron: 4, brace: 1, chain: 2 }, phases: [
    { w: { heavy: 4, iron: 4, brace: 1, chain: 2 }, feint: 0.5 },
    { w: { close: 4, board: 5, grape: 3, iron: 3 }, feint: 0 },
    { w: { heavy: 6, iron: 3, close: 1 }, feint: 0 },
  ] }, // 셋의 버릇을 차례로 쓴다. 고치거나 물러나지 않아 여덟 수 안에 결판이 난다
});
/** 이겼을 때 움직이는 평판. */
export const FOE_REP = {
  smuggler: { blue: 3 },
  raider: { red: -4, blue: 2 },
  gunner: { red: -4, blue: 2 },
  ghost: { lamp: 4 },
  red: { red: -10, blue: 4, lamp: 2 },
  shell: { blue: 4 },
  twin: { blue: 2, lamp: 4 },
  redfox: { red: -10, blue: 4, lamp: 2 },
  redhook: { red: -10, blue: 4, lamp: 2 },
  reddrum: { red: -10, blue: 4, lamp: 2 },
  redflag: { red: -10, blue: 4, lamp: 2 },
} as const satisfies Record<keyof typeof FOES, Partial<Record<(typeof FACTIONS)[number], number>>>;

// ── 큰 꿈 ──
/** 상단, 약속, 붉은 돛, 새 이름 적기. */
export const DREAMS = ["trade", "promise", "fleet", "chart"] as const;
/** 붉은 돛의 선장이 다니는 해역. 순서대로 수배가 붙는다. */
export const WANTED = { fog: ["redfox", "redhook"], far: ["reddrum"] } as const;
export const FLAGSHIP = "redflag";
