import { describe, expect, it } from "vitest";
import { checkMessage } from "../../scripts/i18n/messages";
import { narrativeRows } from "../../scripts/i18n/narrative";
import { TRIP_TEXT } from "../../shared/content/crew";
import { storyTextKo } from "../../shared/copy/story-ko";
import { STORY } from "../../shared/content/story";
import { TRIPS } from "../../shared/game/rules";

// 1단계 보관 사본의 TRIP_TEXT에 실제 기본값과 성장값을 넣은 결과.
const trips = {
  speed: ["배가 8% 빨라짐", "배가 12% 빨라짐"],
  supply: ["먼 항해의 보급품을 1개 덜 씀", "먼 항해의 보급품을 2개 덜 씀"],
  bounty: ["현상금을 30% 더 받음", "현상금을 50% 더 받음"],
  scare: ["짐을 잃어도 절반만 잃음", "짐을 잃어도 조금만 잃음"],
  cheer: ["선원들 사기가 덜 떨어짐", "선원들 사기가 떨어지지 않음"],
  mend: ["입항할 때마다 선체를 1만큼 고침", "입항할 때마다 선체를 2만큼 고침"],
  price: ["비싸게 사 주는 물건을 4% 더 비싸게 팖", "비싸게 사 주는 물건을 7% 더 비싸게 팖"],
  pay: ["의뢰 삯을 10% 더 받음", "의뢰 삯을 20% 더 받음"],
} satisfies Record<keyof typeof TRIPS, [string, string]>;

describe("항해 재주", () => {
  it.each(Object.keys(trips) as (keyof typeof TRIPS)[])("%s 기본과 성장 문구를 보존한다", (id) => {
    expect(TRIPS[id].slice(1).map(TRIP_TEXT[id])).toEqual(trips[id]);
  });
  it("손실과 사기의 표시 경계는 포함 여부를 구별한다", () => {
    expect(TRIP_TEXT.scare(0.499)).toBe("짐을 잃어도 조금만 잃음");
    expect(TRIP_TEXT.scare(0.5)).toBe("짐을 잃어도 절반만 잃음");
    expect(TRIP_TEXT.cheer(4.999)).toBe("선원들 사기가 덜 떨어짐");
    expect(TRIP_TEXT.cheer(5)).toBe("선원들 사기가 떨어지지 않음");
  });
});

describe("이야기와 재주 검수 자료", () => {
  it("원래 후보 번호와 모든 대체 표현, 날짜, 재주 분기를 내보낸다", () => {
    const counts = [4, 7, 5, 6, 6, 4, 12, 5];
    expect(STORY.map((lines) => lines.length)).toEqual(counts);
    const rows = narrativeRows();
    expect(rows.map(({ key }) => key)).toEqual([
      ...counts.flatMap((count, slot) => Array.from({ length: count }, (_, i) => `story/${slot}/${i}`)),
      "story/unknown/port", "story/unknown/found", "story/unknown/crew", "story/unknown/ship",
      "story/days/one", "story/days/many",
      "trip/speed", "trip/supply", "trip/bounty", "trip/scare/half", "trip/scare/little",
      "trip/cheer/less", "trip/cheer/none", "trip/mend", "trip/price", "trip/pay",
    ]);
    for (const row of rows) checkMessage(row, row.ko);
  });
  it("하루 이하와 여러 날을 표시하고 날짜에 조사를 한 번만 붙인다", () => {
    for (const elapsed of [0, 1]) {
      expect(storyTextKo.line(0, 3, { port: "소금섬", elapsed })).toContain("하루가 훌쩍");
    }
    expect(storyTextKo.line(0, 3, { port: "소금섬", elapsed: 2 })).toContain("2일이 훌쩍");
  });

  it("값과 한국어 조사를 같은 자리로 등록하지 않는다", () => {
    const rows = new Map(narrativeRows().map((row) => [row.key, row]));
    const crew = rows.get("story/2/3")!;
    expect(crew.speaker).toBe("갑판장/bosun");
    expect(crew.slots).toMatchObject({ firstCrew: { kind: "text", example: "매눈" }, secondCrew: { kind: "text", example: "잔별" } });
    checkMessage(crew, "{secondCrew} / {firstCrew}");
    expect(rows.get("story/6/8")?.slots.turns).toMatchObject({ kind: "count", example: 5 });
    expect(rows.get("story/5/1")?.slots.gold).toMatchObject({ kind: "money", example: 1_234_567 });
    expect(rows.get("trip/bounty")?.slots.percent).toMatchObject({ kind: "percent", example: 30 });
  });
});
