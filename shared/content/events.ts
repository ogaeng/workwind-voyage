import type { EventText } from "./types";

/** 바다에서 만나는 일. 모두 갑판장이 하는 말이다. 문장은 짧은 입말로, 얻고 잃는 것이 글에서도 드러나게 쓴다. */
export const EVENTS: EventText[] = [
  {
    id: "h-smoke", kind: "horizon", pill: "낯선 연기",
    text: "선장님, 저기 지도에 없는 연기가 올라와요. 누가 밥을 짓든지, 섬이 통째로 타든지 둘 중 하나겠네요.",
    choices: [
      { label: "가 보죠", cost: { ms: "m" }, outcomes: [
        { chance: 0.7, text: "연기 따라 뱃머리를 돌렸더니, 해도에 없던 곳이 코앞에 나타났습니다. 따라오길 잘했네요.", find: true },
        { chance: 0.3, text: "어부들이 솥 걸고 매운탕 끓이던 거였어요. 구경만 하려다 생선까지 얻어 왔습니다.", goods: { good: "fish", size: "m" } },
      ] },
      { label: "그냥 가죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "남의 밥 짓는 데 숟가락 얹으면 눈치 보이죠. 갈 길이나 갑시다." }] },
      { label: "망원경으로 보죠", cost: { ms: "s" }, outcomes: [
        { chance: 0.6, text: "망원경으로 천천히 훑어보니 연기 밑에 해도에 없던 곳이 숨어 있네요. 발품 안 팔고 딱 찾아냈습니다.", find: true },
        { chance: 0.4, text: "눈 시리게 들여다봤는데 짙은 연기만 뭉게뭉게 보여요. 바람이 안 도와주니 영 허탕이네요." },
      ] },
    ],
  },
  {
    id: "h-gulls", kind: "horizon", pill: "갈매기 떼",
    text: "갈매기 떼가 한 자리만 뱅글뱅글 돌아요. 밑에 섬이 있든, 고기 떼가 있든 빈손은 아니겠습니다.",
    choices: [
      { label: "따라가 보죠", cost: { ms: "m" }, outcomes: [
        { chance: 0.5, text: "갈매기 눈썰미가 사람보다 낫네요. 물안개 너머로 처음 보는 곳이 쑥 나왔습니다.", find: true },
        { chance: 0.5, text: "땅은 없고 생선만 잔뜩이네요. 갈매기한테 통행료 좀 떼어 주고 묵직하게 건졌습니다.", goods: { good: "fish", size: "m" } },
      ] },
      { label: "놔둡시다", cost: {}, pass: true, outcomes: [{ chance: 1, text: "갈매기도 먹고살아야죠. 돛대 위에서 시끄럽게만 안 굴면 다행입니다." }] },
      { label: "먹이로 꾀어 보죠", cost: { supply: 1 }, outcomes: [
        { chance: 0.6, text: "던져 준 보급품을 배불리 받아먹더니 갈매기들이 한쪽으로 떼 지어 날아가네요. 뒤를 밟아 처음 보는 곳을 찾았어요.", find: true },
        { chance: 0.4, text: "새 먹이에 눈이 팔렸는지 갈매기가 물고 있던 생선을 갑판에 툭 떨어뜨렸어요. 뜻밖에 싱싱한 생선을 얻었습니다.", goods: { good: "fish", size: "s" } },
      ] },
    ],
  },
  {
    id: "h-glint", kind: "horizon", pill: "반짝이는 빛",
    text: "저 멀리 수평선에서 뭐가 번쩍거려요. 보물 상자면 좋고, 아니면 햇빛에 속은 거겠죠.",
    choices: [
      { label: "다가가 보죠", cost: { ms: "m" }, outcomes: [
        { chance: 0.7, text: "눈이 부셔서 실눈 뜨고 갔더니 웬걸요. 해도에 없던 기막힌 데가 딱 버티고 있습니다.", find: true },
        { chance: 0.3, text: "보물은커녕 떠다니는 유리병 무더기였네요. 그래도 쓸 만한 유리를 조금 건졌습니다.", goods: { good: "glass", size: "s" } },
      ] },
      { label: "눈속임이겠죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "역시 눈이 밝으시네요. 괜히 갔다가 햇빛만 쐬고 올 뻔했습니다." }] },
      { label: "거울로 되비추죠", cost: { ms: "s" }, outcomes: [
        { chance: 0.45, text: "거울로 맞빛을 보냈더니 저쪽에서도 또 번쩍 답하네요. 자리를 딱 짚어 처음 보는 곳을 찾아냈어요.", find: true },
        { chance: 0.55, text: "우리 거울 빛을 본 딴 배가 신호인 줄 알고 다가왔어요. 머쓱해하며 웃다 알짜 장사 소문을 들려주고 갔습니다.", rumor: true },
      ] },
    ],
  },
  {
    id: "h-bell", kind: "horizon", pill: "낯선 종소리",
    text: "안개도 없는데 어디서 종소리가 울려요. 보급품 좀 축내더라도 소리 나는 쪽으로 꺾어 볼까요?",
    choices: [
      { label: "소리 따라가죠", cost: { ms: "m", supply: 1 }, outcomes: [
        { chance: 0.85, text: "종소리가 길잡이였네요. 물길을 따라 들어가니 처음 보는 곳이 눈앞에 펼쳐집니다.", find: true },
        { chance: 0.15, text: "파도에 흔들리던 부표 종이었어요. 헛걸음한 것도 억울한데 돌아오다 선체까지 긁혔습니다.", hurt: "s" },
      ] },
      { label: "못 들은 척하죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "저도 방금 헛것 들은 셈 치렵니다. 바다에선 괜히 궁금하면 손해더라고요." }] },
      { label: "우리도 종 치죠", cost: { ms: "s" }, outcomes: [
        { chance: 0.45, text: "한 번 치면 저쪽도 댕 하고 답하더군요. 소리 주고받으며 방향을 잡았더니 처음 보는 곳이 나왔어요.", find: true },
        { chance: 0.55, text: "힘껏 종을 울려 봤는데 물결 소리만 들리고 감감무소식이네요. 혼자 북 치고 장구 친 셈이 됐습니다." },
      ] },
    ],
  },
  {
    id: "h-current", kind: "horizon", pill: "낯선 물살",
    text: "어, 키를 놓았는데 배가 슬쩍 옆으로 끌려가요. 이 물살, 어디로 데려가려는 눈치입니다.",
    choices: [
      { label: "맡겨 보죠", cost: { ms: "s" }, outcomes: [
        { chance: 0.65, text: "물살이 제법 고집스럽더라고요. 끌려온 자리에 해도에 없던 곳이 나왔습니다.", find: true },
        { chance: 0.35, text: "한 바퀴 빙 돌고 제자리예요. 바위에 선체만 긁히고 어지럽기만 하네요.", hurt: "s" },
      ] },
      { label: "빠져나옵시다", cost: {}, pass: true, outcomes: [{ chance: 1, text: "노 좀 세게 저었더니 팔이 뻐근하네요. 그래도 배는 멀쩡하니 됐습니다." }] },
      { label: "빈 통 띄워 보죠", cost: { ms: "s" }, outcomes: [
        { chance: 0.5, text: "빈 통이 물살에 둥둥 흘러가다 딱 멈춰 섰어요. 그 자리까지 따라가 보니 처음 보는 곳이 숨어 있더군요.", find: true },
        { chance: 0.5, text: "빈 통이 저 멀리 쏜살같이 떠내려가더니 점처럼 사라졌어요. 아까운 통만 바다에 보태 줬네요." },
      ] },
    ],
  },
  {
    id: "h-shadow", kind: "horizon", pill: "물 밑 그림자",
    text: "선장님, 뱃전 아래로 시커먼 그림자가 스쳐 갔어요. 큰 고기일지 뭘지 뒤를 밟아 볼까요?",
    choices: [
      { label: "뒤쫓아 보죠", cost: { ms: "m" }, outcomes: [
        { chance: 0.65, text: "그림자는 놓쳤는데 엉뚱한 횡재를 했네요. 쫓아가다 보니 처음 보는 곳이 떡하니 있습니다.", find: true },
        { chance: 0.35, text: "한참 쫓고 보니 우리 배 그림자였어요. 민망해서 바다에 숨고 싶었습니다." },
      ] },
      { label: "그냥 보내죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "물 밑에 뭐가 살든 서로 모르는 사이로 지내는 게 속 편합니다." }] },
      { label: "낚싯줄 내리죠", cost: { ms: "s" }, outcomes: [
        { chance: 0.6, text: "묵직한 놈이 낚싯줄을 덥석 물고 배째로 끌고 가더군요. 줄이 풀린 자리에 처음 보는 곳이 떡 나타났습니다.", find: true },
        { chance: 0.4, text: "그림자 주인은 아니겠지만 팔뚝만 한 생선이 펄떡거리며 올라왔어요. 밑져야 본전이라더니 잘 낚았네요.", goods: { good: "fish", size: "s" } },
      ] },
    ],
  },
  {
    id: "h-map", kind: "horizon", pill: "낡은 쪽지",
    text: "갑판 틈 청소하다 낡은 쪽지를 찾았어요. 웬 표시가 그려져 있는데 보물지도 같기도 하네요.",
    choices: [
      { label: "가 봅시다", cost: { ms: "m", supply: 1 }, outcomes: [
        { chance: 0.85, text: "전 주인이 헛소리를 적은 게 아니었네요. 표시한 자리에 처음 보는 곳이 숨어 있었습니다.", find: true },
        { chance: 0.15, text: "보물지도는 아니고 전 주인 장보기 목록이었어요. 그래도 뒷면에 눌어붙은 돈을 찾았습니다.", money: "s" },
      ] },
      { label: "도로 끼워 두죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "다음 선장한테 넘겨주는 걸로 합시다. 설렘이라도 남겨 줘야죠." }] },
      { label: "딴 배에 물어보죠", cost: { ms: "s" }, outcomes: [
        { chance: 0.5, text: "지나던 노련한 뱃사람이 표시를 보자마자 무릎을 치더군요. 짚어 준 길로 갔더니 처음 보는 곳이 나왔어요.", find: true },
        { chance: 0.5, text: "고개를 갸웃거리며 이 표시는 생전 처음 본대요. 미안했는지 대신 항구 장사 소문을 하나 일러 줬습니다.", rumor: true },
      ] },
    ],
  },
  {
    id: "h-light", kind: "horizon", pill: "깜빡이는 빛",
    text: "대낮에 저쪽에서 불빛이 깜빡거려요. 누군가 신호를 보내는 것 같은데 가까이 가 볼까요?",
    choices: [
      { label: "가까이 가죠", cost: { ms: "s" }, outcomes: [
        { chance: 0.5, text: "불빛 따라 바짝 붙었더니, 지금까지 못 보던 곳이 떡 나타났습니다. 불빛도 반가웠나 봐요.", find: true },
        { chance: 0.5, text: "거울 들고 장난치던 꼬마들이었어요. 미안했던지 동네 소문을 하나 일러 주더군요.", rumor: true },
      ] },
      { label: "손만 흔들죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "저쪽에서도 신나서 팔을 흔드네요. 서로 안부만 묻고 지나갑시다." }] },
      { label: "등불로 답하죠", cost: { supply: 1 }, outcomes: [
        { chance: 0.6, text: "보급품 등불을 깜빡였더니 저쪽도 반갑게 불을 껌뻑여 주네요. 불빛 따라 붙었더니 처음 보는 곳이 나왔습니다.", find: true },
        { chance: 0.4, text: "신호가 멋지다며 저쪽 배에서 박수를 치고 돈을 조금 던져 줬어요. 등불 기름값은 톡톡히 뽑았네요.", money: "s" },
      ] },
    ],
  },
  {
    id: "w-squall", kind: "weather", pill: "먹구름 온다",
    text: "선장님, 저 먹구름이 딱 우리 배만 노리고 오네요. 비바람을 뚫을까요, 돛을 접을까요?",
    choices: [
      { label: "뚫고 가죠", cost: {}, outcomes: [
        { chance: 0.45, text: "흠뻑 젖긴 했는데 남는 장사예요. 파도에 떠밀려 온 멀쩡한 짐을 건져 올렸습니다.", goods: { good: "any", size: "s" } },
        { chance: 0.55, text: "바람이 생각보다 매섭네요. 겨우 빠져나왔는데 선체가 성한 데가 없습니다.", hurt: "m" },
      ] },
      { label: "돛을 접읍시다", cost: {}, pass: true, outcomes: [{ chance: 1, text: "소나기 지나갈 동안 빗물 받아 갑판이나 닦았어요. 배가 반짝반짝합니다." }] },
      { label: "통에 빗물 받죠", cost: { ms: "s" }, outcomes: [
        { chance: 0.6, text: "통마다 빗물을 그득히 받아 뒀더니 마침 물 떨어진 배가 반가워하네요. 달라는 대로 팔고 돈을 조금 벌었어요.", money: "s" },
        { chance: 0.4, text: "물 좀 차오르나 싶었는데 돌풍이 홱 불어 통이 죄다 엎어졌어요. 갑판만 물바다가 되고 빈손입니다." },
      ] },
    ],
  },
  {
    id: "w-fog", kind: "weather", pill: "짙은 안개",
    text: "앞에 뱃머리도 안 보일 지경이에요. 북 치며 살살 갈지, 걷힐 때까지 쉴지 정해야겠습니다.",
    choices: [
      { label: "북 치며 가죠", cost: { ms: "s" }, outcomes: [
        { chance: 0.6, text: "북소리 듣고 마주 오던 배가 반갑게 인사하더군요. 덤으로 귀한 소문까지 얻어 들었습니다.", rumor: true },
        { chance: 0.4, text: "둥둥 치면서 나왔더니 어느새 맑은 하늘이네요. 박자 감각만 좀 늘었습니다." },
      ] },
      { label: "기다려 보죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "안개 속에서 차 한 잔 끓여 마셨습니다. 아무것도 안 보이니 풍경 걱정도 없네요." }] },
      { label: "돛 다 펴고 뚫죠", cost: {}, outcomes: [
        { chance: 0.5, text: "앞도 안 보이는데 냅다 달렸더니 뱃머리에 웬 짐짝이 턱 걸렸어요. 멀쩡한 교역품을 공짜로 주웠습니다.", goods: { good: "any", size: "s" } },
        { chance: 0.5, text: "역시 무리였네요, 안개 속 바위를 미처 못 보고 쾅 부딪쳤습니다. 선체가 꽤 상해서 속이 쓰려요.", hurt: "m" },
      ] },
    ],
  },
  {
    id: "w-heat", kind: "weather", pill: "바람 없는 땡볕",
    text: "바람 한 점 없이 볕만 뜨겁네요. 이럴 땐 바다에 풍덩 빠져서 식히고 가는 게 상책 아닐까요?",
    choices: [
      { label: "잠깐 쉬다 가죠", cost: { ms: "s" }, outcomes: [
        { chance: 0.5, text: "잠수해서 놀다 보니 물 밑에 돈 될 만한 게 떨어져 있더군요. 더위도 식히고 짭짤합니다.", money: "m" },
        { chance: 0.2, text: "빈손이긴 한데 살 것 같네요. 갑판이 달군 솥뚜껑 같던 참에 잘 쉬었습니다." },
        { chance: 0.3, text: "시원하게 헤엄치고 올라오니 묶어 둔 짐이 흘러갔네요. 더위 식히려다 짐을 조금 잃었습니다.", lose: "s" },
      ] },
      { label: "그늘에 버티죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "돛 그늘에 붙어 부채질만 했습니다. 땀은 좀 났어도 젖은 옷 말릴 일은 없네요." }] },
      { label: "남는 물 팔아 보죠", cost: { supply: 1 }, outcomes: [
        { chance: 0.8, text: "볕이 뜨거우니 지나던 배마다 목이 바짝 탔나 봐요. 시원한 보급품 물을 팔아 돈을 조금 벌었습니다.", money: "s" },
        { chance: 0.2, text: "목청껏 외치는 새에 햇볕에 물이 미지근해져 버렸어요. 아무도 안 사 가서 우리끼리 나눠 마셨네요." },
      ] },
    ],
  },
  {
    id: "w-swell", kind: "weather", pill: "산만 한 너울",
    text: "선장님, 앞쪽 파도가 언덕만 해요. 배를 태워 넘을지, 비스듬히 피해 갈지 말씀해 주세요.",
    choices: [
      { label: "타고 넘죠", cost: {}, outcomes: [
        { chance: 0.4, text: "속이 철렁했는데 갑판을 보세요. 파도가 생선을 한가득 쏟아 놓고 갔습니다.", goods: { good: "fish", size: "m" } },
        { chance: 0.35, text: "너무 높이 떴다가 쿵 내려앉았어요. 선체에서 안 나던 삐걱 소리가 납니다.", hurt: "m" },
        { chance: 0.25, text: "배가 확 기우는 바람에 짐이 바다로 굴러떨어졌어요. 아까워라, 손도 못 써 봤네요.", lose: "s" },
      ] },
      { label: "비켜 갑시다", cost: {}, pass: true, outcomes: [{ chance: 1, text: "파도 눈치 보며 살살 돌아 나왔습니다. 멀미 안 난 것만 해도 다행이죠." }] },
      { label: "보급품 덜고 넘죠", cost: { supply: 1 }, outcomes: [
        { chance: 0.6, text: "보급품을 덜어 배가 가벼워지니 파도를 사뿐히 넘었어요. 덤으로 너울이 싱싱한 생선까지 갑판에 올려 줬습니다.", goods: { good: "fish", size: "s" } },
        { chance: 0.4, text: "배를 가볍게 한 덕에 큰 파도를 안전하게 넘었습니다. 따로 건진 건 없어도 배가 성하니 됐죠." },
      ] },
    ],
  },
  {
    id: "w-star", kind: "weather", pill: "별똥별이다!",
    text: "하늘 좀 올려다보세요, 별똥별이 비처럼 쏟아져요. 돛 좀 늦추고 구경하고 갈까요?",
    choices: [
      { label: "구경하고 가죠", cost: { ms: "s" }, outcomes: [
        { chance: 0.6, text: "옆을 지나던 배가 별 구경 값이라며 돈을 던져 주고 갔어요. 밤바다에 별일도 다 있네요.", money: "s" },
        { chance: 0.4, text: "눈은 호강했는데 뒷목이 뻐근하네요. 소원은 빌었으니 본전은 뽑았습니다." },
      ] },
      { label: "소원만 빌죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "바쁜 뱃사람은 눈 감고 소원 하나 빌면 그만이죠. 부자 되게 해 달라고 했습니다." }] },
      { label: "떨어진 데 가 보죠", cost: { ms: "m" }, outcomes: [
        { chance: 0.65, text: "별이 떨어진 모래톱에 가 보니 모래가 녹아 영롱한 유리가 됐더군요. 눈 호강하고 유리를 넉넉히 챙겼어요.", goods: { good: "glass", size: "m" } },
        { chance: 0.2, text: "별 떨어지는 데만 쳐다보다 얕은 모래톱에 턱 걸렸어요. 빠져나오느라 선체가 조금 상했습니다.", hurt: "s" },
        { chance: 0.15, text: "한참 찾아갔는데 별은커녕 바닷물만 목욕물처럼 뜨끈하네요. 발 담그다 그냥 돌아왔습니다." },
      ] },
    ],
  },
  {
    id: "w-rainbow", kind: "weather", pill: "바다 위 무지개",
    text: "무지개가 바로 앞 바다에 발을 담그고 있어요. 저 끝에 뭐가 있는지 가 보고 싶지 않으세요?",
    choices: [
      { label: "끝까지 가 보죠", cost: { ms: "m" }, outcomes: [
        { chance: 0.5, text: "먼저 온 사람들이 소원 빌며 놓고 간 돈이 둥둥 떠 있네요. 감사히 챙겼습니다.", money: "l" },
        { chance: 0.2, text: "한참을 달렸는데 무지개만 슬금슬금 도망가요. 역시 잡힐 듯 안 잡히는 게 매력이죠." },
        { chance: 0.3, text: "무지개 끝만 쳐다보다 암초를 못 봤어요. 밑바닥이 드르륵 긁혀 선체가 조금 상했습니다.", hurt: "s" },
      ] },
      { label: "눈으로만 보죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "가까이 가면 금방 흐려지더라고요. 여기서 보는 색이 제일 곱습니다." }] },
      { label: "무지개 물 담죠", cost: { supply: 1 }, outcomes: [
        { chance: 0.6, text: "무지개 비친 물을 병에 담았더니 지나던 배가 일곱 빛깔 물이라며 반색하네요. 톡톡히 값을 받고 팔았어요.", money: "s" },
        { chance: 0.4, text: "빛깔까지 담으려 부지런히 떴는데 병에 넣자마자 그냥 멀건 바닷물이네요. 보급품만 아깝게 썼습니다." },
      ] },
    ],
  },
  {
    id: "d-barrel", kind: "drift", pill: "떠다니는 통",
    text: "파도에 흔들릴 때마다 달그락거리는 통이 떠내려와요. 안에 뭐가 들었는지 건져 볼까요?",
    choices: [
      { label: "건져 보죠", cost: { ms: "s" }, outcomes: [
        { chance: 0.6, text: "통 안에 또 통, 그 안에 또 통이에요. 약 올리나 했더니 맨 안엔 멀쩡한 물건이 들었네요.", goods: { good: "any", size: "s" } },
        { chance: 0.1, text: "기대하고 뚜껑을 땄는데 셔츠 단추만 달랑 굴러다녀요. 소리 하나는 요란했네요." },
        { chance: 0.3, text: "건지려던 통이 파도에 밀려 뱃전을 들이받았네요. 물건은커녕 선체가 조금 상했습니다.", hurt: "s" },
      ] },
      { label: "두고 갑시다", cost: {}, pass: true, outcomes: [{ chance: 1, text: "그렇죠, 저 통도 어디 바쁘게 가는 길이겠죠. 괜히 붙잡지 맙시다." }] },
      { label: "줄 걸어 끌어오죠", cost: { supply: 1 }, outcomes: [
        { chance: 0.5, text: "보급품 밧줄로 살살 당겼더니 통 밑바닥에 매달려 있던 돈주머니가 딸려 왔어요. 공들인 보람이 쏠쏠합니다.", money: "s" },
        { chance: 0.5, text: "줄이 스치자마자 통이 꼬르륵 소리를 내며 물속으로 가라앉아 버렸어요. 밧줄만 헛되이 썼네요." },
      ] },
    ],
  },
  {
    id: "d-raft", kind: "drift", pill: "닭이 탄 뗏목",
    text: "세상에, 뗏목 위에 닭 한 마리가 꼿꼿이 앉아 있어요. 보급품 좀 나눠 주고 태워 주고 싶네요.",
    choices: [
      { label: "태워 주죠", cost: { supply: 1 }, outcomes: [
        { chance: 0.5, text: "근처 지나던 배가 자기네 닭이라며 반가워하더군요. 고맙다고 사례까지 두둑이 받았습니다.", money: "m" },
        { chance: 0.5, text: "모이만 배불리 먹더니 홰를 치고 날아가 버렸어요. 닭이 저렇게 잘 나는 줄 처음 알았습니다." },
      ] },
      { label: "경례만 하죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "선장 대 선장으로 정중히 경례했습니다. 저 닭, 눈빛이 범상치 않더군요." }] },
      { label: "주인 찾아 주죠", cost: { ms: "m" }, outcomes: [
        { chance: 0.9, text: "선장님, 품평회 상 받은 귀한 닭이래요! 주인이 고맙다며 큰돈을 아낌없이 쥐여 줬습니다.", money: "l" },
        { chance: 0.1, text: "이 배 저 배 물어봐도 닭 주인은 못 찾았네요. 대신 수소문하는 김에 근처 배에서 장사 소문을 얻어 들었어요.", rumor: true },
      ] },
    ],
  },
  {
    id: "d-net", kind: "drift", pill: "엉킨 그물",
    text: "버려진 그물이 키에 휘감겼어요. 찬찬히 풀면 안에 뭐가 걸려 있을지도 모르겠습니다.",
    choices: [
      { label: "풀어 보죠", cost: { ms: "s" }, outcomes: [
        { chance: 0.7, text: "손이 좀 시렸는데 보람 있네요. 엉킨 그물 속에서 쓸 만한 물건을 건져 냈습니다.", goods: { good: "any", size: "s" } },
        { chance: 0.3, text: "속은 텅 비었고 그물 추만 뱃전에 부딪혀 선체가 긁혔어요. 시간만 썼네요.", hurt: "s" },
      ] },
      { label: "끊고 가죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "칼로 싹둑 자르니 속이 다 시원하네요. 배도 다시 잘 나갑니다." }] },
      { label: "힘껏 확 당기죠", cost: {}, outcomes: [
        { chance: 0.5, text: "하나둘셋 하고 힘껏 당겼더니 그물에 엉킨 교역품이 줄줄이 딸려 올라왔어요. 힘쓴 보람이 제대로네요.", goods: { good: "any", size: "m" } },
        { chance: 0.5, text: "너무 세게 잡아당기는 바람에 키가 우지끈 소리를 냈어요. 그물은 떨어졌는데 선체가 상하고 말았습니다.", hurt: "m" },
      ] },
    ],
  },
  {
    id: "d-letter", kind: "drift", pill: "유리병 편지",
    text: "코르크 마개를 꾹 막은 병이 둥둥 떠 있어요. 안에 편지가 말려 있는데 열어 볼까요?",
    choices: [
      { label: "열어 봅시다", cost: { ms: "s" }, outcomes: [
        { chance: 0.6, text: "어느 항구 시세가 꼼꼼히 적혀 있어요. 누군지 몰라도 장사 소문 잘 얻었습니다.", rumor: true },
        { chance: 0.4, text: "'이걸 읽는 사람은 심심한 사람'이라고 딱 한 줄 적혔네요. 어쩐지 좀 억울합니다." },
      ] },
      { label: "다시 띄우죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "남의 연애편지면 부끄럽잖아요. 주인 찾아가라고 살살 밀어 보냈습니다." }] },
      { label: "온 길 거슬러 가죠", cost: { ms: "m" }, outcomes: [
        { chance: 0.8, text: "물길을 거슬러 갔더니 편지 띄운 분이 아직 부두에 서 있더군요. 바로 답장해 준 값이라며 돈을 쥐여 줬어요.", money: "l" },
        { chance: 0.2, text: "한참을 거슬러 올랐는데 물살이 휙 바뀌며 갈피를 잃었어요. 누가 띄웠는지는 영영 수수께끼네요." },
      ] },
    ],
  },
  {
    id: "d-crate", kind: "drift", pill: "떠밀린 상자",
    text: "이름표가 물에 다 번진 나무 상자가 떠 있어요. 임자도 모르는데 슬쩍 열어 보고 싶습니다.",
    choices: [
      { label: "뚜껑 따 보죠", cost: {}, outcomes: [
        { chance: 0.35, text: "안이 뽀송뽀송하네요. 어디 내놔도 팔릴 만한 교역품이 고스란히 들어 있습니다.", goods: { good: "any", size: "m" } },
        { chance: 0.35, text: "선장님, 벌집이었어요! 윙윙 쫓아오는 바람에 짐까지 떨구고 정신없이 도망쳤습니다.", lose: "s" },
        { chance: 0.3, text: "달랑 종이 한 장 들었는데 '상자 만드는 법'이 적혀 있네요. 만든 사람이 참 짓궂네요." },
      ] },
      { label: "그대로 두죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "주인이 애타게 찾고 있겠죠. 물에 덜 젖길 빌면서 지나왔습니다." }] },
      { label: "임자 찾아 주죠", cost: { ms: "m" }, outcomes: [
        { chance: 0.85, text: "희미한 글씨를 더듬어 겨우 임자를 찾아 줬습니다. 잊고 있던 상자라며 반가워하더니 돈으로 두둑이 사례하네요.", money: "l" },
        { chance: 0.15, text: "여기저기 물어보고 다녔지만 끝내 임자는 못 만났어요. 대신 말 붙인 상인한테 장사 소문을 얻어 들었습니다.", rumor: true },
      ] },
    ],
  },
  {
    id: "s-trader", kind: "ship", pill: "목마른 상선",
    text: "저 상선, 마실 물은 동나고 술만 가득하대요. 우리 보급품 좀 나눠 줄까요?",
    choices: [
      { label: "물 나눠 주죠", cost: { supply: 1 }, outcomes: [
        { chance: 0.6, text: "물 한 통에 눈물을 글썽이며 사례금을 쥐여 주네요. 덤으로 알짜 소문까지 들었습니다.", money: "s", rumor: true },
        { chance: 0.4, text: "수중에 현금이 없다며 짐칸에서 물건을 꺼내 주더군요. 이쪽도 나쁘지 않습니다.", goods: { good: "any", size: "s" } },
      ] },
      { label: "인사만 하죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "아쉬워하긴 하던데, 술이라도 안 떨어져서 다행이라고 합시다." }] },
      { label: "술 한 통 사죠", cost: { money: "s" }, outcomes: [
        { chance: 0.6, text: "술 한 통 사서 열어 봤더니 밑바닥에 웬 교역품이 깔려 있네요. 술값보다 훨씬 남는 장사였습니다.", goods: { good: "any", size: "m" } },
        { chance: 0.4, text: "기대하고 한 모금 맛봤는데 찌릿하게 쉬어서 영락없는 식초네요. 생선 초무침에나 써야겠습니다." },
      ] },
    ],
  },
  {
    id: "s-ferry", kind: "ship", pill: "길 잃은 배",
    text: "나룻배가 길을 잃었는지 손님들이 잔뜩 화가 나 있어요. 항구 쪽까지 데려다주면 고마워하겠네요.",
    choices: [
      { label: "이끌어 주죠", cost: { ms: "m" }, outcomes: [
        { chance: 0.6, text: "무사히 데려다드리니 손님들이 주머니를 털어 돈을 모아 주네요. 진땀 뺀 보람이 있습니다.", money: "m" },
        { chance: 0.1, text: "서로 돈 내겠다고 실랑이만 한참 하다가 배가 떠났어요. 고맙다는 말만 실컷 들었습니다." },
        { chance: 0.3, text: "나룻배를 바짝 끌고 가다 물살에 쿵 부딪쳤어요. 길은 찾아 줬는데 선체가 상했습니다.", hurt: "m" },
      ] },
      { label: "방향만 알리죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "손가락으로 콕 집어 알려 줬어요. 뱃사공이 고개를 끄덕이긴 했는데, 믿어도 되려나요." }] },
      { label: "손님 달래 주죠", cost: { supply: 1 }, outcomes: [
        { chance: 0.7, text: "보급품을 나눠 줬더니 성났던 손님들이 배가 차며 누그러졌어요. 고맙다며 주머니를 털어 돈을 조금 모아 줬습니다.", money: "s" },
        { chance: 0.3, text: "허기를 달랜 손님 하나가 눈을 반짝이며 다가오더군요. 고마움 표시라며 귀한 장사 소문을 슬쩍 들려줬어요.", rumor: true },
      ] },
    ],
  },
  {
    id: "s-race", kind: "ship", pill: "경주 제안",
    text: "옆 배 젊은 선장이 저쪽 부표까지 내기 경주하자며 웃어요. 한판 붙어 볼까요?",
    choices: [
      { label: "받아 줍시다", cost: {}, outcomes: [
        { chance: 0.5, text: "선장님, 우리가 코앞 차이로 이겼습니다! 젊은 선장이 씩 웃더니 깔끔하게 내기 돈을 넘겨주네요.", money: "m" },
        { chance: 0.5, text: "무리해서 돛을 당기다 선체가 상했어요. 이기긴커녕 수리비만 걱정하게 생겼네요.", hurt: "m" },
      ] },
      { label: "늙은 척하죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "허리가 아프다고 했더니 진짜 믿고 조심히 가라네요. 역시 연륜이 최고입니다." }] },
      { label: "심판만 봐 주죠", cost: { ms: "s" }, outcomes: [
        { chance: 0.6, text: "깃발 흔들며 공정하게 심판을 봐 줬더니 양쪽 다 만족하네요. 수고했다며 심판비로 돈을 조금 챙겨 줬습니다.", money: "s" },
        { chance: 0.4, text: "간발의 차로 진 선장이 억울하다며 한참 투덜대더군요. 하소연 속에 섞인 알짜 장사 소문을 쏙 주워 들었어요.", rumor: true },
      ] },
    ],
  },
  {
    id: "s-peddler", kind: "ship", pill: "떠돌이 장수",
    text: "보따리 장수가 배를 바짝 붙였어요. 속은 비밀이라는데 꾸러미 하나 사 보고 싶기도 합니다.",
    choices: [
      { label: "사 보죠", cost: { money: "s" }, outcomes: [
        { chance: 0.7, text: "보따리를 풀어 보니 꽤 값나가는 물건이네요. 파는 분은 이게 뭔지도 몰랐나 봐요.", goods: { good: "any", size: "s" } },
        { chance: 0.3, text: "팔던 사람도 정체를 모르던 잡동사니였어요. 미안하다며 소문 하나로 퉁치고 갔습니다.", rumor: true },
      ] },
      { label: "지갑 숨기죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "살 생각 없다고 했더니 옆 배로 잽싸게 노를 젓네요. 장사꾼은 부지런합니다." }] },
      { label: "제일 큰 걸 사죠", cost: { money: "m" }, outcomes: [
        { chance: 0.4, text: "선장님, 큰마음 먹고 제일 큰 꾸러미를 샀더니 웬걸요! 값나가는 교역품이 빈틈없이 가득합니다.", goods: { good: "any", size: "l" } },
        { chance: 0.6, text: "보따리를 풀고 또 풀었더니 맨 안 작은 꾸러미는 텅 비어 있네요. 장수 양반, 포장 솜씨 하나는 끝내줍니다." },
      ] },
    ],
  },
  {
    id: "s-choir", kind: "ship", pill: "합창하는 배",
    text: "저 배에서 합창 연습을 하는데 자꾸 한 음이 비어요. 우리도 목청 좀 보태 줄까요?",
    choices: [
      { label: "같이 부르죠", cost: { ms: "s" }, outcomes: [
        { chance: 0.55, text: "화음이 딱 맞아떨어지니까 배가 들썩이더군요. 흥이 올랐는지 답례로 물건까지 얹어 줍니다.", goods: { good: "any", size: "s" } },
        { chance: 0.15, text: "제가 힘껏 한 소절 보탰더니 저쪽이 뚝 멈췄어요. 눈치 보며 슬금슬금 멀어지네요." },
        { chance: 0.3, text: "노래에 맞춰 신나게 발을 굴렀더니 짐이 바다로 굴러떨어졌네요. 박자가 너무 좋았습니다.", lose: "s" },
      ] },
      { label: "박수만 치죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "구경꾼이 있어야 노래할 맛도 나죠. 박수 크게 쳐 줬더니 답례로 손을 흔드네요." }] },
      { label: "신청곡 부탁하죠", cost: { money: "s" }, outcomes: [
        { chance: 0.8, text: "돈을 쥐여 주고 신청곡을 청했더니 요즘 항구 시세를 노래로 읊어 주네요. 귀 호강하며 장사 소문까지 얻었어요.", rumor: true },
        { chance: 0.2, text: "돈까지 내고 들었는데 딱 그 빠진 한 음에서 또 뚝 끊겼어요. 노래가 끝나도 어쩐지 뒤가 찜찜합니다." },
      ] },
    ],
  },
  {
    id: "d-keg", kind: "drift", pill: "봉인된 술통",
    text: "단단히 봉인된 술통이 물 위에 둥둥 떠 있네요. 통째로 올릴까요, 마개만 살짝 따 볼까요?",
    choices: [
      { label: "통째로 싣죠", cost: {}, outcomes: [
        { chance: 0.45, text: "열어 보니 젖지도 않은 멀쩡한 교역품이 가득하네요. 제대로 횡재했습니다.", goods: { good: "any", size: "m" } },
        { chance: 0.4, text: "으악, 젖은 통이 갑판에서 떼굴떼굴 굴렀어요. 우리 짐이 바다로 떨어지고 말았습니다.", lose: "m" },
        { chance: 0.15, text: "속은 텅 비고 바닷물만 찰랑거리네요. 힘만 빼고 말았습니다." },
      ] },
      { label: "마개만 따 보죠", cost: { ms: "s" }, outcomes: [
        { chance: 0.5, text: "속은 비었는데 마개 틈에 동전이 끼어 있었어요. 소소하지만 돈 조금 건졌습니다.", money: "s" },
        { chance: 0.5, text: "김빠진 바람만 푹 새고 아무것도 없네요. 괜히 눈치만 봤습니다." },
      ] },
      { label: "두고 갑시다", cost: {}, pass: true, outcomes: [{ chance: 1, text: "수상한 통은 안 건드리는 게 상책이죠. 멀어지는 걸 보니 좀 아쉽긴 하네요." }] },
    ],
  },
  {
    id: "d-chest", kind: "drift", pill: "잠긴 궤짝",
    text: "녹슨 자물쇠가 채워진 궤짝을 건졌습니다. 도끼로 내리칠까요, 천천히 따 볼까요?",
    choices: [
      { label: "도끼로 깨죠", cost: {}, outcomes: [
        { chance: 0.35, text: "힘껏 내리쳤더니 번쩍이는 큰돈이 쏟아졌어요. 이 맛에 도끼를 챙겨 다닙니다.", money: "l" },
        { chance: 0.65, text: "아이고, 도끼가 빗나가며 갑판을 찍었네요. 궤짝은커녕 선체가 크게 상했습니다.", hurt: "l" },
      ] },
      { label: "살살 따 보죠", cost: { ms: "s" }, outcomes: [
        { chance: 0.9, text: "손이 좀 저리지만 깔끔하게 열었어요. 안에서 쏠쏠한 돈을 챙겼습니다.", money: "m" },
        { chance: 0.1, text: "한참을 매달려 열었더니 텅 빈 궤짝이네요. 누가 자물쇠만 채워 버렸나 봐요." },
      ] },
      { label: "그냥 넘기죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "임자 모를 궤짝은 괜히 찝찝하죠. 도로 바다에 흘려보냈습니다." }] },
    ],
  },
  {
    id: "d-seal", kind: "drift", pill: "걸린 물개",
    text: "물개가 낡은 그물에 감겨 낑낑대고 있어요. 가까이 붙어 풀까요, 보급품으로 달랠까요?",
    choices: [
      { label: "붙어 풀어 주죠", cost: {}, outcomes: [
        { chance: 0.45, text: "고맙다는 건지 물개가 뱃머리로 생선을 몰아다 주네요. 싱싱한 생선 얻었습니다.", goods: { good: "fish", size: "m" } },
        { chance: 0.35, text: "놀랐는지 거세게 몸부림을 치다 뱃전을 쳤어요. 선체가 조금 상했습니다.", hurt: "s" },
        { chance: 0.2, text: "그물이 풀리자마자 뒤도 안 돌아보고 쏜살같이 가 버렸어요. 인사라도 하고 가지 그랬네요." },
      ] },
      { label: "달래며 풀어 주죠", cost: { supply: 1 }, outcomes: [
        { chance: 0.8, text: "기분이 풀렸는지 잠수했다가 바닥에서 물건을 물어다 줬어요. 꽤 쓸 만해 보이네요.", goods: { good: "any", size: "s" } },
        { chance: 0.2, text: "보급품만 배불리 얻어먹고는 유유히 헤엄쳐 가 버렸네요. 팔자 참 좋습니다." },
      ] },
      { label: "그냥 지나가죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "마침 지나가던 다른 배가 다가가 풀어 주네요. 이제야 마음이 놓입니다." }] },
    ],
  },
  {
    id: "d-bottles", kind: "drift", pill: "묶인 유리병",
    text: "빨간 병이랑 파란 병이 노끈에 나란히 묶여 떠 있어요. 어느 쪽을 먼저 따 볼까요?",
    choices: [
      { label: "빨간 병 따죠", cost: {}, outcomes: [
        { chance: 0.4, text: "마개를 뽑으니 동전이 우르르 굴러 나왔어요. 빨간 병에 돈이 숨어 있었네요.", money: "m" },
        { chance: 0.35, text: "으악, 붉은 연기가 펑 터졌어요. 깜짝 놀라 물러서다 짐을 바다로 떨궜습니다.", lose: "s" },
        { chance: 0.25, text: "색만 요란하지 속은 텅 비어 있네요. 괜히 가슴만 두근거렸습니다." },
      ] },
      { label: "파란 병 따죠", cost: { ms: "s" }, outcomes: [
        { chance: 0.6, text: "돌돌 말린 쪽지가 들어 있네요. 어느 항구 장사 소문이 꼼꼼히 적혀 있습니다.", rumor: true },
        { chance: 0.4, text: "잔뜩 기대하고 폈더니 심심해서 그린 낙서뿐이네요. 바다가 참 한가한가 봅니다." },
      ] },
      { label: "다 두고 가죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "색깔 고운 것일수록 탈이 많더라고요. 미련 없이 흘려보냈습니다." }] },
    ],
  },
  {
    id: "s-dice", kind: "ship", pill: "주사위 내기",
    text: "옆 배 선장이 심심하다며 주사위 내기를 걸어오네요. 선장님, 운 좀 시험해 볼까요?",
    choices: [
      { label: "크게 걸죠", cost: { money: "m" }, outcomes: [
        { chance: 0.5, text: "야, 주사위가 기가 막히게 떨어졌어요. 저쪽 선장 얼굴이 굳더니 큰돈을 내놓네요.", money: "l" },
        { chance: 0.5, text: "이런, 바닥 눈만 줄줄이 나왔어요. 크게 건 돈을 고스란히 잃고 말았습니다." },
      ] },
      { label: "작게 걸죠", cost: { money: "s" }, outcomes: [
        { chance: 0.5, text: "가볍게 굴렸는데 우리가 이겼네요. 쏠쏠하게 챙겼으니 기분이 좋습니다.", money: "m" },
        { chance: 0.5, text: "아깝게 져서 건 돈을 내줬어요. 작게 걸길 정말 다행입니다." },
      ] },
      { label: "사양하죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "바다에서 노름은 안 한다며 손사래를 쳤어요. 저쪽도 웃으며 뱃머리를 돌렸습니다." }] },
    ],
  },
  {
    id: "s-leak", kind: "ship", pill: "물 새는 상선",
    text: "물이 새는 상선이 급하게 손을 흔드네요. 붙어서 짐을 옮겨 줄까요, 보급품만 넘길까요?",
    choices: [
      { label: "짐 옮겨 주죠", cost: { ms: "m" }, outcomes: [
        { chance: 0.45, text: "한참 땀을 뺐더니 목숨을 구했다며 짐을 잔뜩 나눠 줬어요. 창고가 묵직합니다.", goods: { good: "any", size: "l" } },
        { chance: 0.35, text: "파도가 치는 바람에 배끼리 쾅 부딪쳤어요. 짐은 옮겼는데 우리 선체가 상했습니다.", hurt: "m" },
        { chance: 0.2, text: "온종일 매달려 겨우 배를 살렸네요. 고맙다는 인사만 실컷 듣고 돌아섰습니다." },
      ] },
      { label: "보급품 주죠", cost: { supply: 1 }, outcomes: [
        { chance: 0.7, text: "보급품이 급했다며 아주 고마워하네요. 성의라며 사례로 돈 조금 챙겨 줬습니다.", money: "s" },
        { chance: 0.3, text: "보답할 게 마땅치 않다며 귓속말을 하네요. 꽤 쓸 만한 장사 소문을 얻었습니다.", rumor: true },
      ] },
      { label: "항구에 알리죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "가까운 항구에 구조선을 부르겠다고 외치고 지나왔어요. 부디 잘 버티면 좋겠네요." }] },
    ],
  },
  {
    id: "s-toll", kind: "ship", pill: "바다 통행료",
    text: "수상한 배가 앞을 막고 바다 통행료를 내래요. 따져 볼까요, 돛 올려 뛸까요?",
    choices: [
      { label: "따져 보죠", cost: {}, outcomes: [
        { chance: 0.55, text: "관청 도장 보여 달랬더니 가짜라며 쩔쩔매네요. 입막음으로 되레 돈을 받아 냈습니다.", money: "l" },
        { chance: 0.45, text: "기세등등하게 맞섰다가 실랑이 끝에 짐을 뺏겼어요. 말재주보다 머릿수가 무섭네요.", lose: "m" },
      ] },
      { label: "통행료 내죠", cost: { money: "s" }, outcomes: [
        { chance: 0.8, text: "순순히 돈을 냈더니 미안해졌나 봐요. 대신 항구 장사 소문을 슬쩍 알려 줬습니다.", rumor: true },
        { chance: 0.2, text: "통행료를 날름 챙기더니 영수증도 없이 가 버렸어요. 속은 기분이 영 찝찝하네요." },
      ] },
      { label: "돛 올려 뛰죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "바람을 꽉 받아서 아무 손해 없이 따돌렸습니다. 저 배 꼴 좀 보시죠." }] },
    ],
  },
  {
    id: "s-wedding", kind: "ship", pill: "선상 혼례",
    text: "꽃장식 가득한 배에서 혼례를 올리네요. 잔치에 낄까요, 축의금만 보낼까요?",
    choices: [
      { label: "잔치에 끼죠", cost: { ms: "m", supply: 1 }, outcomes: [
        { chance: 0.55, text: "보급품 보태며 한참 놀았더니 신랑 집안이 통이 크네요. 답례로 큰돈을 쥐여 줬습니다.", money: "l" },
        { chance: 0.3, text: "흥에 겨워 덩실덩실 춤추다 그만 짐을 바다에 빠뜨렸어요. 신나게 놀고 손해 봤네요.", lose: "s" },
        { chance: 0.15, text: "보급품 나눠 주고 시간만 잔뜩 썼네요. 남은 건 잔치 음식으로 부른 배뿐입니다." },
      ] },
      { label: "축의금 내죠", cost: { money: "s" }, outcomes: [
        { chance: 0.6, text: "축의금을 건넸더니 신부가 환하게 웃네요. 답례품이라며 물건을 챙겨 줬습니다.", goods: { good: "any", size: "s" } },
        { chance: 0.4, text: "돈 내고 인사하는 김에 하객이랑 수다를 떨었어요. 알짜 장사 소문을 건졌습니다.", rumor: true },
      ] },
      { label: "멀리서 축하하죠", cost: {}, pass: true, outcomes: [{ chance: 1, text: "갑판에서 목청껏 잘 살라고 외쳐 줬어요. 저쪽에서도 손 흔들며 웃네요." }] },
    ],
  },
];
