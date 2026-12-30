import { expect, it } from "vitest";
import { CREW_TEXT, TRIP_TEXT } from "../../shared/content/crew";
import { SHIP_TEXT } from "../../shared/content/things";
import { storyTextKo } from "../../shared/copy/story-ko";
import { storyOf } from "../../shared/game/story";
import { makeView, sidebarLabel } from "../../shared/game/view";
import type { Past } from "../../shared/schema";
import { T } from "../../shared/text";
import { testCatalog } from "../helpers/catalog";
import { atSea } from "../helpers/game";

it("금액과 시장 경고의 분기를 한국어로 표시한다", () => {
  expect(T.port.won(12345)).toBe("12,345G");
  expect(T.port.warnSome(1, "항구이")).toBe("항구이에서 1개까지만 이득이고, 더 사면 손해입니다");
  expect(T.port.warnSome(2, null)).toBe("2개까지만 이득이고, 더 사면 손해입니다");
  expect(T.port.giftGot(0, "소금", 0, 2)).toBe("덤 +0G");
  expect(T.port.giftGot(null, "소금", 0, 2)).toBe("덤은 창고가 꽉 차 싣지 못함");
  expect(T.port.giftGot(null, "소금", 1, 2)).toBe("덤 소금 1개 (창고가 모자람)");
  expect(T.port.giftGot(null, "소금", 2, 2)).toBe("덤 소금 2개");
});

it("남은 시간이 분 경계를 넘을 때와 도착했을 때를 구별한다", () => {
  const label = (left: number) => sidebarLabel(makeView(atSea({ sailedMs: 600_000 - left }), {
    cat: testCatalog, blowing: false, codex: [], notices: [], problem: null,
  }), { ...testCatalog, T });
  expect([1, 60_000, 60_001, 0].map(label)).toEqual([
    "둘째 불빛까지 1분", "둘째 불빛까지 1분", "둘째 불빛까지 2분", "둘째 불빛 앞바다",
  ]);
  expect(T.port.tailwind(0)).toBe("순풍 덕에 바로");
  expect(T.port.tailwind(1)).toBe("순풍 덕에 1분");
});

it("해역별 보급과 해도 출발지의 끝 공백을 보존한다", () => {
  expect(T.port.supplyFog(1)).toBe("항해 한 번에 하나씩 씁니다");
  expect(T.port.supplyFog(2)).toBe("항해마다 하나, 안개 해역은 둘씩 씁니다");
  expect(T.port.supplyFar(1, 3)).toBe("항해마다 하나, 먼 바다는 셋씩 씁니다");
  expect(T.port.supplyFar(2, 4)).toBe("항해마다 하나, 안개 해역은 둘, 먼 바다는 넷씩 씁니다");
  expect(T.chart.exitFrom("항구이")).toBe("항구이에서 ");
});

it("알림에서 제목을 그대로 쓰고 나머지 건수가 있을 때만 붙인다", () => {
  expect(T.notice.asking("{n}$&<b>", 0)).toBe("승인 대기 · {n}$&<b>");
  expect(T.notice.waiting("짐 나르기", 1)).toBe("응답 대기 · 짐 나르기 외 1건");
  expect(T.notice.done("짐 나르기", 2)).toBe("완료 · 짐 나르기 외 2건");
});

it("재주의 값과 지난 선장의 이야기 선택을 보존한다", () => {
  expect(TRIP_TEXT.bounty(1.3)).toBe("현상금을 30% 더 받음");
  expect(TRIP_TEXT.scare(0.5)).toBe("짐을 잃어도 절반만 잃음");
  expect(TRIP_TEXT.scare(0.49)).toBe("짐을 잃어도 조금만 잃음");
  const p: Past = {
    n: 1, name: "보라", dream: "trade", done: { choice: 1 }, since: null, until: 1, arrivals: 37, start: "p1", tone: 0,
    look: { ship: "plain", sail: "sail-plain", dye: null, grade: 1 }, crew: [], heir: null, found: [], best: 120, grown: [], names: [], beaten: [], fought: null,
  };
  expect(storyOf(p, { cat: testCatalog, CREW_TEXT, SHIP_TEXT, story: storyTextKo })).toEqual([
    "항구일에서 낡은 돛단배 한 척으로 시작했습니다. 그때는 여기까지 올 줄 아무도 몰랐죠.",
    "마지막까지 탄 배는 두돛배예요. 긁힌 자국마다 어디서 생겼는지 다 기억합니다.",
    "선원 자리는 자주 비어 있었습니다. 그래도 갑판장 하나는 끝까지 곁에 있었죠.",
    "아직 해도에 못 그린 곳이 많습니다. 다음 사람 몫으로 남겨 둔 셈이죠.",
    "궂은 날도 제법 겪었지만 배는 늘 무사히 항구로 돌아왔습니다. 그거면 됐죠.",
    "돈은 들어온 만큼 나갔습니다. 그래도 밥 굶은 날은 없었어요.",
    "큰 장날이 선 바다 위에 세 바다의 물건을 한가득 펼쳤어요. 해 질 때까지 흥정 소리가 끊이지 않았습니다.",
    "37번의 항해를 마치고 키를 넘깁니다. 바다는 그대로니 언제든 놀러 오세요.",
  ]);
});
