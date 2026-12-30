import { createFormatter } from "../copy/format";
import { createTripText } from "../copy/trip";
import type { CrewId, Faction, Skill, Standing } from "../schema";
import type { CREW, TRIPS } from "../game/rules";

type Role = (typeof CREW)[CrewId]["role"];

export const ROLE_TEXT: Record<Role, string> = { pilot: "항해사", gunner: "포술장", doctor: "의사", purser: "회계" };

/** who: 한 줄 소개, hello: 처음 만났을 때, back: 내린 뒤 다시 만났을 때, aboard: 배에 탄 뒤 주점에서 하는 말. 그림은 face-<id>. */
export const CREW_TEXT: Record<CrewId, { name: string; who: string; hello: string; back: string; aboard: string[] }> = {
  star: {
    name: "잔별", who: "낮엔 졸아도 밤별만 뜨면 지름길을 딱 짚어요.",
    hello: "흐암… 술잔에 뜬 거품이 꼭 은하수 같네요. 밤바다 갈 배면 저도 데려가요, 별 따라가면 길 안 헤매거든요.",
    back: "어라, 한숨 자고 깼더니 돌아오셨네… 잘 주무셨어요? 자리 있으면 또 태워 줘요.",
    aboard: [
      "어젯밤엔 반짝이는 별 셋을 묶어 멸치자리라고 이름 붙였어요. 꽤 그럴싸하죠?",
      "낮엔 돛 그늘에 누워 있으면 딱이에요. 해 떨어질 때만 살살 흔들어 깨워 주세요.",
      "방금 본 등불이 별인 줄 알고 한참 쳐다봤지 뭐예요… 아직 잠이 덜 깼나 봐요.",
    ],
  },
  gull: {
    name: "너울", who: "머리 위 갈매기 말을 통역하는 늙은 뱃사람이죠.",
    hello: "뭐라, 저 배 냄새가 구수하다고? 이 녀석이 선장 배에 타자고 성화니 어쩔 수 없구먼, 자리 좀 내주게.",
    back: "오랜만이구먼! 이 녀석이 아까부터 부두 끝에서 선장 배 온다고 끼룩대더니만 딱 맞췄어.",
    aboard: [
      "방금 이 녀석이 건어물을 물어 왔구먼. 어디서 슬쩍했는지는 묻지 말라고 하네, 허허.",
      "머리 위가 좀 무겁긴 해도 모자 값 굳어서 좋아. 다만 생선 굽는 날엔 자꾸 머리를 쪼아 대서 탈이지.",
      "저 녀석 끼룩거리는 걸 보니 내일 바람은 서쪽에서 불겠다네. 구름 냄새 하나는 기막히게 맡는다니까.",
    ],
  },
  scope: {
    name: "매눈", who: "말수는 없어도 한 번 겨누면 틀림없이 맞힙니다.",
    hello: "포가 썩 쓸 만하군. 빈자리 있으면 태우시오, 빗나가는 법은 없으니.",
    back: "다시 왔군. 화약은 안 눅눅하게 챙겨 뒀소.",
    aboard: [
      "저기 촛불 심지 보이지. 지금 쏘면 불만 딱 끌 수 있소.",
      "한쪽 눈을 감아야 거리가 보이오. 조는 게 아니니 오해 마시오.",
      "현상금 깎으려는 작자가 제일 싫소. 약조한 값은 끝까지 받아야지.",
    ],
  },
  boom: {
    name: "천둥", who: "폭죽을 좋아하고 목소리가 대포처럼 우렁차요.",
    hello: "뭐라, 배추를 사러 가자고, 아, 배에 타라고? 당장 올라가지, 심심할 때 폭죽도 팡팡 터뜨려 주마!",
    back: "어이, 선장! 반가워서 폭죽 하나 쐈더니 주점이 연기 천지네, 쫓겨나기 전에 얼른 태워 줘!",
    aboard: [
      "주점 주인이 자꾸 조용히 하래서 귓속말로 했는데 왜 컵이 흔들리지? 이 집 상판이 영 부실하네!",
      "수염 끝이 또 그을렸다고? 어젯밤에 불꽃놀이 시험하다가 그랬지, 냄새가 아주 구수하지 않아?",
      "해적 놈들 만나면 내가 뱃머리에서 호통 한 번 질러 줄게! 귀마개 안 낀 놈들은 다 주저앉을걸!",
    ],
  },
  ladle: {
    name: "모락", who: "국 한 그릇이면 다 낫는다는 어르신이에요.",
    hello: "어이구, 선장 얼굴이 왜 이리 핼쑥해, 끼니는 챙겨 먹었나? 나 좀 태워 줘, 뱃사람들 속부터 뜨끈하게 데워 놔야지.",
    back: "아이고, 잘 지냈어, 밥은 안 거르고 다녔지? 국자 닦아 뒀으니 언제든 다시 불러 줘.",
    aboard: [
      "뱃멀미도 속이 비어서 오는 거야. 뜨끈한 생선국 한 사발 훌훌 마시면 눈이 번쩍 뜨인다니까.",
      "선원들 얼굴이 축 처질 땐 잔소리보다 국이 약이지. 김 나는 국 한 그릇 퍼 주면 금세 웃거든.",
      "안경에 김이 서려서 소금인지 설탕인지 헷갈렸네. 뭐 어때, 배고프면 달달한 국도 맛있는 법이지.",
    ],
  },
  needle: {
    name: "골무", who: "겁은 많아도 찢어진 돛과 배를 기막히게 꿰매죠.",
    hello: "저, 저기 혹시 파도가 많이 세진 않죠? 사실 사람보다 배 꿰매는 걸 더 잘하는데, 구멍 날까 봐 걱정돼서 같이 타야겠어요.",
    back: "아, 다친 데는 없으시죠, 배에도 금 안 갔죠? 바늘이랑 실 새로 챙겨 뒀으니까 필요하면 불러 주세요.",
    aboard: [
      "아까 갑판에 틈이 손톱만큼 벌어졌길래 얼른 꿰매 뒀어요. 바람 들어가면 배도 감기 걸리거든요.",
      "줄자로 돛대 둘레를 재 봤는데 지난주보다 줄어든 것 같지 않아요? 안개 먹고 쪼그라든 건 아니겠죠?",
      "솔직히 뱃사람들은 너무 튼튼해서 약 쓸 일이 없어요. 차라리 찢어진 돛 깁는 게 마음은 편하네요.",
    ],
  },
  coin: {
    name: "짤랑", who: "인사말에도 값을 매기는 능글맞은 장사꾼입니다.",
    hello: "어이쿠, 첫인사도 원래 돈을 받는데 선장한텐 공짜로 쳐 드리죠. 저랑 같이 다니면 손해 볼 장사는 없을 텐데, 손잡으실래요?",
    back: "오랜만이라 반가움 값까지 얹어야겠는데, 이번엔 특별히 깎아 드리죠. 다시 같이 돈 좀 만져 볼까요?",
    aboard: [
      "방금 주점 주인이랑 물값 흥정하다가 안주까지 덤으로 얻어냈어요. 입만 잘 놀려도 반은 남는 법이죠.",
      "귀걸이가 유난히 번쩍이지 않아요? 손님 눈을 이걸로 살짝 홀려 놓으면 값이 쑥 올라가거든요.",
      "오늘 날씨 칭찬 한마디에 얼마 쳐 주실래요? 에이, 정색하긴, 선장한테는 외상으로 달아 둘게요.",
    ],
  },
  ledger: {
    name: "주판", who: "우스갯소리까지 장부에 적는 깐깐한 양반이에요.",
    hello: "배 출납이 꽤 허술해 보이는군요, 방금 장부에 적어 두었습니다. 제 자리가 비어 있다면 끝자리까지 딱 맞춰 드리겠습니다.",
    back: "재회 시각과 날씨를 방금 기록했습니다. 다시 승선하게 되면 밀린 정산부터 깔끔히 처리하겠습니다.",
    aboard: [
      "아까 선원 하나가 썰렁한 농담을 해서 장부 비고란에 적어 뒀습니다. 웃은 사람이 아무도 없었다고도 썼지요.",
      "의뢰인이 삯을 슬쩍 덜 주려 하길래 조목조목 따져 받아 냈습니다. 빈틈이 있으면 영 잠이 안 오거든요.",
      "주점 탁자가 약간 기울어진 것도 적어 두었습니다. 술잔이 흘러 손해가 나면 증거로 써야 하니까요.",
    ],
  },
};

/** trip/{id}의 원문. 수치에 따라 뜻이 달라지는 재주는 끝 키로 나눈다. */
export const tripKo = {
  speed: "배가 {percent}% 빨라짐",
  supply: "먼 항해의 보급품을 {supplies}개 덜 씀",
  bounty: "현상금을 {percent}% 더 받음",
  scare: { half: "짐을 잃어도 절반만 잃음", little: "짐을 잃어도 조금만 잃음" },
  cheer: { less: "선원들 사기가 덜 떨어짐", none: "선원들 사기가 떨어지지 않음" },
  mend: "입항할 때마다 선체를 {hull}만큼 고침",
  price: "비싸게 사 주는 물건을 {percent}% 더 비싸게 팖",
  pay: "의뢰 삯을 {percent}% 더 받음",
} as const satisfies Record<keyof typeof TRIPS, string | Record<string, string>>;

const trips: Readonly<Record<string, string>> = {
  "trip/speed": tripKo.speed, "trip/supply": tripKo.supply, "trip/bounty": tripKo.bounty,
  "trip/scare/half": tripKo.scare.half, "trip/scare/little": tripKo.scare.little,
  "trip/cheer/none": tripKo.cheer.none, "trip/cheer/less": tripKo.cheer.less,
  "trip/mend": tripKo.mend, "trip/price": tripKo.price, "trip/pay": tripKo.pay,
};
const { render } = createFormatter();
export const TRIP_TEXT = createTripText((key, values) => values === undefined ? trips[key] : render(trips[key], values));

/** 전투 재주의 이름은 T.fight.move에 있다. */
export const SKILL_TEXT: Record<Skill, string> = {
  tack: "바람이 우리 편이 되고 덜 맞음",
  slip: "한 대도 맞지 않고 빠져나옴",
  aim: "막아도 통하는 센 쇠공",
  salvo: "선체, 돛, 선원을 한꺼번에 쏨",
  soup: "우리 선원이 기운을 차림",
  stitch: "선체와 돛을 한꺼번에 고침",
  bribe: "상대가 한 수 놓치고 선원도 줄어듦",
  haul: "이기면 받는 돈이 절반 더 늘어남",
};

export const FACTION_TEXT: Record<Faction, { name: string; line: string }> = {
  blue: { name: "푸른 돛 상인회", line: "항구 시세를 꽉 쥔 장사꾼 모임이라 친해지면 값을 후하게 쳐 줍니다." },
  lamp: { name: "등대지기회", line: "등대와 해도를 돌보는 분들이라 새 곳을 찾아오면 제일 반겨 줘요." },
  red: { name: "붉은 돛", line: "이기면 삐지고 부탁 들어주면 금세 풀리는, 속 좁고 단순한 해적들이죠." },
};
export const STANDING_TEXT: Record<Standing, string> = { hostile: "적대", cold: "냉랭", plain: "보통", warm: "우호", kin: "한식구" };
