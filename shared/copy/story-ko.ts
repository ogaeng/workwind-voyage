import { createFormatter, type Values } from "./format";
import { storyValues, type StoryLineStyle } from "./story";

type Line = StoryLineStyle & { ko: string };

/** 자리와 후보 번호는 shared/content/story.ts의 원래 순서다. */
export const storyKo = {
  lines: [
    [
      { ko: "{port}에서 낡은 돛단배 한 척으로 시작했습니다. 그때는 여기까지 올 줄 아무도 몰랐죠." },
      { ko: "첫 닻을 올린 곳은 {port}. 배는 삐걱거렸지만 바람 하나는 좋았습니다.", particles: { port: ["이었어요", "였어요"] } },
      { ko: "{port}에서 돛단배로 떠난 지 {elapsed}, 참 멀리도 왔습니다. 닻 올리며 들뜨던 마음이 아직 생생해요.", format: "elapsed" },
      { ko: "지난 선장 이야기를 들으며 {port}에서 다시 돛단배를 띄웠어요. 어느새 {elapsed} 훌쩍 흘렀습니다.", format: "elapsed", particles: { elapsed: ["이", "가"] } },
    ],
    [
      { ko: "돛단배는 어느새 어엿한 {ship} 됐습니다. 갑판 닦는 일만 세 배로 늘었어요.", particles: { ship: ["이", "가"] } },
      { ko: "마지막까지 탄 배는 {ship}. 긁힌 자국마다 어디서 생겼는지 다 기억합니다.", particles: { ship: ["이에요", "예요"] } },
      { ko: "{dyePort} 물감으로 물들인 돛은 멀리서도 눈에 띄었죠. 아이들이 부두에서 먼저 알아보고 손을 흔들었습니다." },
      { ko: "뱃머리에 별등을 단 배로 지도 밖까지 다녀왔습니다. 돌아올 때마다 부두에서 별이 들어오는 줄 알더군요." },
      { ko: "쾌속선을 골라 타고 물 위를 미끄러지듯 다녔어요. 바람에 제 모자만 몇 개나 날아갔는지 모릅니다." },
      { ko: "배가 불룩한 상선을 타고 다녔습니다. 짐을 가득 실은 날엔 갈매기 앉을 자리도 없었죠." },
      { ko: "뱃전이 두툼한 싸움배를 몰았어요. 겉은 무서워도 빨래는 늘 뱃머리에 널었습니다." },
    ],
    [
      { ko: "선원 자리는 자주 비어 있었습니다. 그래도 갑판장 하나는 끝까지 곁에 있었죠." },
      { ko: "가장 오래 함께한 사람은 {closestCrew}. 눈빛만 봐도 국이 짠지 싱거운지 알 정도였습니다.", particles: { closestCrew: ["이었어요", "였어요"] } },
      { ko: "여덟 선원이 모두 이 배를 거쳐 갔습니다. 주점마다 우리 자리가 하나씩 있었어요." },
      { ko: "{firstCrew} {secondCrew} 있어 갑판이 조용할 날이 없었습니다. 조용하면 오히려 걱정이 됐죠.", particles: { firstCrew: ["과", "와"], secondCrew: ["이", "가"] } },
      { ko: "{teller} 묵혀 둔 사연을 끝까지 들려줬어요. 그날 밤은 다들 등불 곁에서 한참을 깨어 있었습니다.", particles: { teller: ["은", "는"] } },
    ],
    [
      { ko: "아직 해도에 못 그린 곳이 많습니다. 다음 사람 몫으로 남겨 둔 셈이죠." },
      { ko: "{firstFound} 처음 찾은 날이 아직도 생생해요. 다들 난간에 매달려 입을 못 다물었습니다.", particles: { firstFound: ["을", "를"] } },
      { ko: "해도 빈칸에 {discoveries}곳을 새로 채워 넣었어요. 맨 마지막에 적은 이름이 {lastFound}.", particles: { lastFound: ["이었죠", "였죠"] } },
      { ko: "찾은 곳이 {discoveries}곳이나 돼서 해도에 더 적을 자리가 없었어요. 결국 뒷장까지 빌려 썼습니다." },
      { ko: "아무것도 없던 자리에 {firstName} 적었습니다. 이제 그 바다를 지나는 배는 다들 그렇게 부르겠죠.", particles: { firstName: ["이라고", "라고"] } },
      { ko: "지도 밖에 이름을 {names}개 지어 줬어요. {lastName} 밤새 고민해서 붙인 이름입니다.", particles: { lastName: ["은", "는"] } },
    ],
    [
      { ko: "궂은 날도 제법 겪었지만 배는 늘 무사히 항구로 돌아왔습니다. 그거면 됐죠." },
      { ko: "포는 한 번도 쏘지 않았어요. 덕분에 포구에 제비가 둥지를 틀었습니다." },
      { ko: "싸움은 영 우리 체질이 아니었습니다. 대신 배 고치는 솜씨가 몰라보게 늘었죠." },
      { ko: "시비 거는 배를 몇 번 혼내 줬더니 소문이 났어요. 나중엔 멀리서 먼저 비켜 가더군요." },
      { ko: "그 시끄럽던 붉은 돛도 꺾어 봤습니다. 호통 소리만큼은 끝내 못 이겼지만요." },
      { ko: "여우, 갈고리, 북소리 선장을 하나씩 꺾었습니다. 수배서를 떼는 손맛이 제법이었어요." },
    ],
    [
      { ko: "돈은 들어온 만큼 나갔습니다. 그래도 밥 굶은 날은 없었어요." },
      { ko: "한때는 {gold}골드를 한 손에 쥐었어요. 무거워서 두 손으로 다시 들었습니다.", format: "gold" },
      { ko: "{grownPort} 우리가 끝까지 키운 항구예요. 갈 때마다 부두가 한 뼘씩 길어져 있었죠.", particles: { grownPort: ["은", "는"] } },
      { ko: "끝까지 키운 항구만 {ports}곳입니다. 이제 어딜 가도 밥값은 안 받겠다고 해요." },
    ],
    [
      { ko: "오래 품은 꿈을 끝내 이뤘습니다. 그날따라 바람이 유난히 순했어요." },
      { ko: "바다 위에 큰 장날을 열고 잔칫상부터 차렸습니다. 끝없이 이어진 상 얘기가 아직도 주점마다 돌아요." },
      { ko: "큰 장날이 선 바다 위에 세 바다의 물건을 한가득 펼쳤어요. 해 질 때까지 흥정 소리가 끊이지 않았습니다." },
      { ko: "바다 위 큰 장날은 풍악 소리로 열었습니다. 갑판마다 춤판이 벌어져 배가 죄다 들썩였어요." },
      { ko: "약속한 바닷가에서 여덟이 다시 만났습니다. 불가에 둘러앉아 밤새 지난 항해를 이야기했어요." },
      { ko: "약속한 바닷가에 여덟이 모여 저마다 하나씩 넣어 국을 끓였습니다. 이상한 맛이었는데도 솥 바닥까지 비웠죠." },
      { ko: "여덟과 다시 만난 바닷가에서 신발을 벗고 나란히 걸었습니다. 뒤돌아보니 모래밭에 발자국이 아홉 줄로 남았어요." },
      { ko: "붉은 기함과 맞붙어 {turns}수 만에 돛을 내리게 했습니다. 선장님이 끝까지 직접 지휘한 싸움이었죠." },
      { ko: "부선장에게 지휘를 맡겨 {turns}수 만에 붉은 기함을 꺾었어요. 선장님은 뱃머리에서 팔짱만 끼고 계셨습니다." },
      { ko: "지도의 끝에서 다 같이 누워 하늘을 올려다봤어요. 그 섬 이름은 {island}입니다." },
      { ko: "지도의 끝에서 모닥불을 피우고 둘러앉았습니다. 서로의 얼굴을 보며 {island} 이름을 지었어요.", particles: { island: ["이라고", "라고"] } },
      { ko: "지도의 끝에서 지나온 뱃길을 하나하나 되짚었어요. 그 섬은 {island} 이름으로 남았습니다.", particles: { island: ["이라는", "라는"] } },
    ],
    [
      { ko: "{voyages}번의 항해를 마치고 키를 넘깁니다. 바다는 그대로니 언제든 놀러 오세요." },
      { ko: "항해 {voyages}번, 일지는 여기서 덮습니다. 다음 장은 새 선장님이 써 주시겠죠." },
      { ko: "{heir} 다음 선장을 따라나섰습니다. 항해 {voyages}번의 이야기도 함께 실어 보냈어요.", particles: { heir: ["은", "는"] } },
      { ko: "항해 {voyages}번을 마치고 선원들과 부두에서 헤어졌어요. 다들 등을 돌리고서야 눈물을 훔치더군요." },
      { ko: "항해 {voyages}번을 마치고 지도를 다음 선장에게 넘깁니다. 우리가 적은 이름은 그대로 두었어요." },
    ],
  ] as readonly (readonly Line[])[],
  unknown: { port: "어느 항구", found: "어느 섬", crew: "어느 선원", ship: "어느 배" },
  days: { one: "하루", many: "{days}일" },
};

const { render } = createFormatter();

export function renderStoryKo(line: Line, values: Values): string {
  return render(line.ko, storyValues("ko", (key, slots) =>
    key === "story/days/one" ? storyKo.days.one : render(storyKo.days.many, slots!), line, values));
}

export const storyTextKo = {
  unknown: storyKo.unknown,
  line(slot: number, index: number, values?: Values): string {
    const line = storyKo.lines[slot][index];
    return values === undefined ? line.ko : renderStoryKo(line, values);
  },
};
