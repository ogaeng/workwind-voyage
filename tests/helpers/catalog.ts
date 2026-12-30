// 규칙 시험용 자료. 진짜 글이 바뀌어도 이것은 그대로다.
import type { Catalog, DiscoveryText, EventText, JobText } from "../../shared/content/types";

export const testCatalog: Catalog = {
  ports: [
    { id: "p1", name: "항구일", dim: "첫 불빛", text: "첫째 항구다.", specials: ["salt", "fish"], again: ["또 왔다."], person: { name: "n1", hello: "어서 오게." } },
    { id: "p2", name: "항구이", dim: "둘째 불빛", text: "둘째 항구다.", specials: ["glass", "salt"], again: ["또 왔다."], person: { name: "n1", hello: "어서 오게." } },
    { id: "p3", name: "항구삼", dim: "셋째 불빛", text: "셋째 항구다.", specials: ["rope", "oil"], again: ["또 왔다."], person: { name: "n2", hello: "어서 오게." } },
    { id: "p4", name: "항구사", dim: "넷째 불빛", text: "넷째 항구다.", specials: ["tea", "fish"], again: ["또 왔다."], person: { name: "n2", hello: "어서 오게." } },
    { id: "p5", name: "항구오", dim: "다섯째 불빛", text: "다섯째 항구다.", specials: ["oil", "glass"], again: ["또 왔다."], person: { name: "n3", hello: "어서 오게." } },
    { id: "p6", name: "항구육", dim: "여섯째 불빛", text: "여섯째 항구다.", specials: ["tea", "rope"], again: ["또 왔다."], person: { name: "n3", hello: "어서 오게." } },
    { id: "q1", region: "fog", name: "안개일", dim: "일째 등불", text: "안개 속 항구다.", specials: ["wax", "bell"], again: ["또 왔다."], person: { name: "m1", hello: "어서 오게." } },
    { id: "q2", region: "fog", name: "안개이", dim: "이째 등불", text: "안개 속 항구다.", specials: ["pearl", "mirror"], again: ["또 왔다."], person: { name: "m2", hello: "어서 오게." } },
    { id: "q3", region: "fog", name: "안개삼", dim: "삼째 등불", text: "안개 속 항구다.", specials: ["bell", "pearl"], again: ["또 왔다."], person: { name: "m3", hello: "어서 오게." } },
    { id: "q4", region: "fog", name: "안개사", dim: "사째 등불", text: "안개 속 항구다.", specials: ["mirror", "wax"], again: ["또 왔다."], person: { name: "m4", hello: "어서 오게." } },
    { id: "q5", region: "fog", name: "안개오", dim: "오째 등불", text: "안개 속 항구다.", specials: ["wax", "tea"], again: ["또 왔다."], person: { name: "m5", hello: "어서 오게." } },
    { id: "q6", region: "fog", name: "안개육", dim: "육째 등불", text: "안개 속 항구다.", specials: ["pearl", "oil"], again: ["또 왔다."], person: { name: "m6", hello: "어서 오게." } },
  ],
  discoveries: [
    { id: "f1", name: "발견일", text: "찾았다.", again: "또 찾았다.", gift: { kind: "part", part: "sail-moon" } },
    { id: "f2", name: "발견이", text: "찾았다.", again: "또 찾았다.", gift: { kind: "part", part: "hold-whale" } },
    { id: "f3", name: "발견삼", text: "찾았다.", again: "또 찾았다.", gift: { kind: "money", size: "l" } },
    { id: "f4", name: "발견사", text: "찾았다.", again: "또 찾았다.", gift: { kind: "goods", good: "tea", size: "m" } },
    { id: "f5", name: "발견오", text: "찾았다.", again: "또 찾았다.", gift: { kind: "money", size: "m" } },
    { id: "f6", name: "발견육", text: "찾았다.", again: "또 찾았다.", gift: { kind: "goods", good: "oil", size: "s" } },
    { id: "f7", name: "발견칠", text: "찾았다.", again: "또 찾았다.", gift: { kind: "money", size: "m" } },
    { id: "f8", name: "발견팔", text: "찾았다.", again: "또 찾았다.", gift: { kind: "goods", good: "salt", size: "l" } },
    { id: "x1", region: "fog", name: "안개발견1", text: "찾았다.", again: "또 찾았다.", gift: { kind: "part", part: "plate-shell" } },
    ...[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n): DiscoveryText => ({ id: `x${n}`, region: "fog", name: `안개발견${n}`, text: "찾았다.", again: "또 찾았다.", gift: { kind: "money", size: "m" } })),
  ],
  events: [
    ...["h1", "h2", "h3"].map((id): EventText => ({
      id, kind: "horizon", pill: "수평선에 연기!", text: "연기가 보인다.",
      choices: [
        { label: "다가간다", cost: { ms: "m" }, outcomes: [{ chance: 0.75, text: "섬이다.", find: true }, { chance: 0.25, text: "안개였다." }] },
        { label: "지나친다", cost: {}, outcomes: [{ chance: 1, text: "갈 길을 간다." }] },
      ],
    })),
    ...["w1", "w2", "w3"].map((id): EventText => ({
      id, kind: "weather", pill: "비가 온다!", text: "비가 온다.",
      choices: [
        { label: "뚫고 간다", cost: {}, outcomes: [{ chance: 0.5, text: "흠뻑 젖었다.", hurt: "m", lose: "s" }, { chance: 0.5, text: "빗물을 팔았다.", money: "s" }] },
        { label: "돌아간다", cost: { ms: "s" }, outcomes: [{ chance: 1, text: "돌아갔다." }] },
      ],
    })),
    ...["d1", "d2", "d3"].map((id): EventText => ({
      id, kind: "drift", pill: "통이 떠 있다!", text: "통이 떠 있다.",
      choices: [
        { label: "건진다", cost: { supply: 1 }, outcomes: [{ chance: 1, text: "짐이다.", goods: { good: "any", size: "m" } }] },
        { label: "둔다", cost: {}, outcomes: [{ chance: 1, text: "떠내려갔다." }] },
      ],
    })),
    ...["s1", "s2", "s3"].map((id): EventText => ({
      id, kind: "ship", pill: "배가 온다!", text: "배가 온다.",
      choices: [
        { label: "한잔 산다", cost: { money: "s" }, outcomes: [{ chance: 1, text: "소문을 들었다.", rumor: true }] },
        { label: "손만 흔든다", cost: {}, outcomes: [{ chance: 1, text: "멀어졌다." }] },
      ],
    })),
    ...["k1", "k2", "k3"].map((id): EventText => ({
      id, region: "fog", kind: "horizon", pill: "안개 속 불빛!", text: "불빛이 깜빡인다.",
      choices: [
        { label: "다가간다", cost: { ms: "m" }, outcomes: [{ chance: 0.75, text: "섬이다.", find: true }, { chance: 0.25, text: "안개였다." }] },
        { label: "소리쳐 본다", cost: { ms: "s" }, outcomes: [{ chance: 0.3, text: "대답이 왔다.", find: true }, { chance: 0.7, text: "조용하다." }] },
        { label: "지나친다", cost: {}, pass: true, outcomes: [{ chance: 1, text: "갈 길을 간다." }] },
      ],
    })),
    ...["a1", "a2", "a3", "a4", "a5"].map((id): EventText => ({
      id, region: "fog", kind: "weather", pill: "안개가 짙다!", text: "앞이 안 보인다.",
      choices: [
        { label: "뚫고 간다", cost: {}, outcomes: [{ chance: 0.5, text: "부딪혔다.", hurt: "m" }, { chance: 0.5, text: "짐을 건졌다.", goods: { good: "any", size: "m" } }] },
        { label: "천천히 간다", cost: { ms: "s" }, outcomes: [{ chance: 1, text: "잔돈을 주웠다.", money: "s" }] },
        { label: "비켜 간다", cost: {}, pass: true, outcomes: [{ chance: 1, text: "돌아갔다." }] },
      ],
    })),
    ...(["smuggler", "raider", "gunner", "ghost", "red"] as const).map((foe): EventText => ({
      id: `b-${foe}`, region: "fog", kind: "ship", pill: "수상한 배다!", text: "배가 다가온다.",
      choices: [
        { label: "맞선다", cost: {}, fight: foe, outcomes: [] },
        { label: "돈을 준다", cost: { money: "m" }, outcomes: [{ chance: 1, text: "받고 떠났다." }] },
        { label: "달아난다", cost: {}, pass: true, outcomes: [{ chance: 1, text: "안개에 숨었다." }] },
      ],
    })),
  ],
  tellers: [
    { id: "t1", name: "정직", line: "내 말은 틀림없네.", lie: 0 },
    { id: "t2", name: "보통", line: "그렇다더군.", lie: 0.2 },
    { id: "t3", name: "허풍", line: "내가 봤다니까!", lie: 0.4 },
  ],
  jobs: [
    { id: "c1", kind: "carry", ask: "날라 주게.", thanks: "고맙네." }, { id: "c2", kind: "carry", ask: "실어 주게.", thanks: "고맙네." },
    { id: "g1", kind: "fetch", ask: "구해 주게.", thanks: "고맙네." }, { id: "g2", kind: "fetch", ask: "찾아 주게.", thanks: "고맙네." },
    { id: "r1", kind: "ride", ask: "태워 주게.", thanks: "고맙네." }, { id: "r2", kind: "ride", ask: "데려다주게.", thanks: "고맙네." },
    { id: "fc", region: "fog", kind: "carry", ask: "날라 주게.", thanks: "고맙네." }, { id: "fg", region: "fog", kind: "fetch", ask: "구해 주게.", thanks: "고맙네." },
    ...(["smuggler", "raider", "gunner", "red"] as const).map((foe): JobText => ({ id: `h-${foe}`, region: "fog", kind: "hunt", foe, ask: "잡아 주게.", thanks: "고맙네." })),
  ],
  foes: (["smuggler", "raider", "gunner", "ghost", "red"] as const).map((id) => ({
    id, name: `적-${id}`, meet: "만났다.", hint: "어딘가 이상하다.", win: "이겼다.", lose: "졌다.", bare: "빈손으로 졌다.", part: "헤어졌다.",
    tell: { iron: "포를 겨눈다.", chain: "사슬을 건다.", grape: "산탄을 넣는다.", close: "다가온다.", open: "물러난다.", mend: "못질한다.", board: "갈고리를 든다.", heavy: "포문을 다 연다.", brace: "웅크린다." },
  })),
  naming: { heads: ["가", "나", "다"], last: [["라"], ["마"], ["바"]], lastTail: "끝섬" },
};
