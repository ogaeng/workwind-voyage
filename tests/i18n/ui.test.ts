import { describe, expect, it } from "vitest";
import { parts } from "../../shared/copy/format";
import { languageKo } from "../../shared/copy/language-ko";
import { uiKo } from "../../shared/copy/ui-ko";
import { T } from "../../shared/text";
import { checkMessage } from "../../scripts/i18n/messages";
import { uiRows } from "../../scripts/i18n/ui";

const P = T.port;

describe("화면 한국어의 문장 경계", () => {
  it("덤 금액이 0인 경우와 창고 때문에 받지 못한 경우를 구별한다", () => {
    expect(P.giftGot(0, "소금", 0, 2)).toBe("덤 +0G");
    expect(P.giftGot(null, "소금", 0, 2)).toBe("덤은 창고가 꽉 차 싣지 못함");
    expect(P.giftGot(null, "소금", 1, 2)).toBe("덤 소금 1개 (창고가 모자람)");
    expect(P.giftGot(null, "소금", 2, 2)).toBe("덤 소금 2개");
  });

  it("의뢰 몫과 항구별 이득 경고, 창고가 찬 경우를 구별한다", () => {
    expect(P.warnSome(1, null)).toBe("1개까지만 이득이고, 더 사면 손해입니다");
    expect(P.warnSome(2, "항구이")).toBe("항구이에서 2개까지만 이득이고, 더 사면 손해입니다");
    expect(P.need(2, 1)).toBe("의뢰용 2개 중 1개 있음 · 1개 더 필요");
    expect(P.need(2, 3)).toBe("의뢰용 2개 다 있음");
    expect(T.hold.room(8, 8, 0)).toBe("8칸 가운데 8칸 씀 · 빈칸 없음");
  });

  it("마지막 항해에서 부족량, 남길 수량과 과거 취급 기록을 구분한다", () => {
    expect([1, 2].map(T.last.missing)).toEqual(["1개 더 필요", "2개 더 필요"]);
    expect([1, 2].map(T.last.keepForLast)).toEqual(["마지막 항해에 쓸 1개는 남겨 두세요", "마지막 항해에 쓸 2개는 남겨 두세요"]);
    expect(T.last.seenAt("맑은 물빛 밀랍", "서쪽에 두 등대가 나란히 선 항구")).toBe("맑은 물빛 밀랍 취급 기록: 서쪽에 두 등대가 나란히 선 항구");
  });

  it("시장과 해도가 시세를 본 항해를 다르게 설명한다", () => {
    expect([0, 1, 2].map((n) => P.seenAt("항구이", 12345, n))).toEqual([
      "항구이 12,345G · 지난 항해 시세", "항구이 12,345G · 지난 항해 시세", "항구이 12,345G · 항해 2번 전 시세",
    ]);
    expect([0, 1, 2].map(T.chart.seen)).toEqual(["이번 항해에 본 시세", "지난 항해에 본 시세", "2번 전 항해에 본 시세"]);
  });

  it("보급품 수량 낱말과 순풍으로 바로 가는 경우를 보존한다", () => {
    expect([1, 2, 3, 4].map((n) => P.supplyFar(1, n))).toEqual([
      "항해마다 하나, 먼 바다는 하나씩 씁니다", "항해마다 하나, 먼 바다는 둘씩 씁니다",
      "항해마다 하나, 먼 바다는 셋씩 씁니다", "항해마다 하나, 먼 바다는 넷씩 씁니다",
    ]);
    expect(P.supplyFar(2, 3)).toBe("항해마다 하나, 안개 해역은 둘, 먼 바다는 셋씩 씁니다");
    expect(P.supplyFog(1)).toBe("항해 한 번에 하나씩 씁니다");
    expect(P.supplyFog(2)).toBe("항해마다 하나, 안개 해역은 둘씩 씁니다");
    expect(P.tailwind(0)).toBe("순풍 덕에 바로");
    expect(P.tailwind(1)).toBe("순풍 덕에 1분");
    expect([5, 0, -5].map(P.speed)).toEqual(["빠르기 +5%", "빠르기 0%", "빠르기 -5%"]);
  });

  it("입항 안내는 첫 의뢰와 나머지 건수를 구별하고 제목을 다시 해석하지 않는다", () => {
    const title = "{n}$&<b>";
    expect(T.notice.waiting(title, 0)).toBe("응답 대기 · {n}$&<b>");
    expect(T.notice.asking(title, 1)).toBe("승인 대기 · {n}$&<b> 외 1건");
    expect(T.notice.done(title, 2)).toBe("완료 · {n}$&<b> 외 2건");
    expect(T.notice.anonymous("abcdef")).toBe("작업 abcdef");
    expect(T.jobs.onEnter(T.jobs.brief("짐 나르기 · 70G", 0))).toBe("입항하면 · 짐 나르기 · 70G");
    expect(T.jobs.onEnter(T.jobs.brief("짐 나르기 · 70G", 2))).toBe("입항하면 · 짐 나르기 · 70G 외 2건");
    expect(T.list([title, "종"])).toBe("{n}$&<b>, 종");
  });

  it("배지용 패턴은 보유 수를 한 번만 보여 주고 출구의 공백은 그대로다", () => {
    expect(P.tradeLabel("소금", "구매", "20G")).toBe("소금 구매 20G");
    expect(P.tradeLabel("보급품", "2개", "")).toBe("보급품 2개");
    expect(P.owned(0)).toBe("0개 있음");
    expect(parts(uiKo.port.owned).map((p) => (typeof p === "string" ? p : p.slot === "count" ? "4" : "?")).join("")).toBe("4개 있음");
    expect(T.chart.exitFrom("항구이")).toBe("항구이에서 ");
    expect(T.chart.exitLabel("항구이", "먼 바다로")).toBe("항구이에서 먼 바다로");
    expect(([0, 1, 2] as const).map((band) => T.isles.dist("항구이", band))).toEqual([
      "항구이에서 두 칸 안", "항구이에서 서너 칸", "항구이에서 다섯 칸 이상",
    ]);
    expect(T.fight.damage("선체", 2)).toBe("선체 −2");
    expect(T.fight.repair("선체", 2)).toBe("선체 +2");
    expect(T.fight.loss(2)).toBe("−2");
    expect(T.fight.gain(2)).toBe("+2");
    expect(T.fight.skillLabel("너울", "쏙 빠지기")).toBe("너울 쏙 빠지기");
    expect(T.fight.skill("너울", "쏙 빠지기")).toBe("너울 · 쏙 빠지기");
  });
});

it("언어 안내 23건에는 저장 언어를 표시하는 한 자리만 있다", () => {
  const rows = uiRows().filter(({ key }) => key.startsWith("ui/language/"));
  expect(rows).toHaveLength(23);
  expect(rows.map(({ key, ko }) => [key, ko])).toStrictEqual(
    Object.entries(languageKo).map(([key, ko]) => [`ui/language/${key}`, ko]),
  );
  expect(rows.filter(({ slots }) => Object.keys(slots).length > 0)).toEqual([
    expect.objectContaining({ key: "ui/language/saved", ko: "저장된 언어: {language}", slots: { language: expect.objectContaining({ kind: "text" }) } }),
  ]);
});

it("단골 표시 번호는 그대로이며 돈의 G 표기는 한 행에서 검수한다", () => {
  const rows = uiRows(), byKey = new Map(rows.map((row) => [row.key, row]));
  expect(byKey.has("ui/port/bond/0")).toBe(false);
  expect(byKey.get("ui/port/bond/1")?.ko).toBe("단골");
  expect(byKey.get("ui/port/bond/2")?.ko).toBe("오랜 단골");
  expect(byKey.get("ui/money")).toMatchObject({ ko: "{amount}G", slots: { amount: { kind: "money" } } });
  expect(P.won(12345)).toBe("12,345G");
  expect(T.tag.money(12345)).toBe("12,345G");
  for (const row of rows) checkMessage(row, row.ko);
});
