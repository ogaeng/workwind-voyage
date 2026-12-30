import type { DiscoveryText } from "./types";

/** 바다에서 찾는 곳. 그림은 find-<id>. */
export const DISCOVERIES: DiscoveryText[] = [
  {
    id: "whale", name: "고래 성당", gift: { kind: "part", part: "hold-whale" },
    text: "저 거대한 갈비뼈 사이로 바람이 낮게 울어요. 다들 모자를 벗었는데, 요리사만 국물이 몇 그릇 나올지 세고 있네요.",
    again: "지난번에 뼈를 떼어 간 자리가 어디였더라. 워낙 많아서 티도 안 나네요.",
  },
  {
    id: "moon", name: "달 빨래터", gift: { kind: "part", part: "sail-moon" },
    text: "아무도 없는데 달빛처럼 하얀 천이 바위에 널려 있어요. 이걸로 돛을 지으면 바람이 알아서 붙겠네요.",
    again: "천은 그새 또 널려 있네요. 빨래하는 분은 이번에도 못 봤습니다.",
  },
  {
    id: "door", name: "문 하나", gift: { kind: "money", size: "l" },
    text: "바다 한가운데 문만 덩그러니 서 있어서 두드렸더니 안에서 '사람 있어요' 하네요. 미안하다며 문틈으로 돈이 나왔습니다.",
    again: "또 두드렸더니 '아까도 오셨잖아요' 하네요. 이번에도 문틈으로 돈이 나왔습니다.",
  },
  {
    id: "garden", name: "물속 꽃밭", gift: { kind: "goods", good: "tea", size: "m" },
    text: "물 밑이 어찌나 맑은지 꽃밭이 그대로 비쳐요. 수면에 뜬 향긋한 찻잎을 넉넉히 건져 올렸습니다.",
    again: "꽃밭은 그대로고 찻잎도 또 떠 있어요. 누가 물을 주는지는 여전히 모릅니다.",
  },
  {
    id: "clock", name: "멈춘 시계탑", gift: { kind: "money", size: "m" },
    text: "반쯤 잠긴 시계탑이 하루 두 번은 기막히게 맞대요. 마침 정각이었는지 시계 밑에서 동전이 우르르 떨어졌습니다.",
    again: "시계는 아직도 그 시각이에요. 이번에도 딱 맞춰 왔네요.",
  },
  {
    id: "library", name: "앵무새 섬", gift: { kind: "goods", good: "oil", size: "m" },
    text: "앵무새들이 옛날 뱃사람 흥정 소리를 똑같이 흉내 내요. 떠드는 틈에 숨겨 둔 기름통을 찾아냈습니다.",
    again: "앵무새들이 지난번 제 말투를 따라 해요. 제가 저렇게 시끄러웠나 싶네요.",
  },
  {
    id: "stairs", name: "물 위 계단", gift: { kind: "goods", good: "glass", size: "m" },
    text: "끝도 없는 돌계단 꼭대기에 올랐더니 바다가 한눈에 들어오네요. 내려오는 길에 맑은 유리까지 주웠습니다.",
    again: "계단이 한 칸 늘어난 것 같은데 기분 탓이겠죠. 경치는 여전합니다.",
  },
  {
    id: "kitchen", name: "도깨비 부엌", gift: { kind: "money", size: "m" },
    text: "아무도 없는데 솥이 보글보글 끓고 상이 차려져 있어요. 배불리 먹고 상 밑에 굴러다니던 돈까지 챙겼습니다.",
    again: "이번엔 숟가락이 사람 수대로 놓여 있어요. 우리가 올 줄 알았나 봅니다.",
  },
];
