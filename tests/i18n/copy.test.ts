import { describe, expect, it } from "vitest";
import { createCopy } from "../../frame/copy";
import { storyOf, storyChoices } from "../../shared/game/story";
import type { Past } from "../../shared/schema";
import { testCopy } from "../frame/copy";
import { locales } from "../../server/generated/locales";
import { readBundle } from "../../shared/copy/bundle";
import { LOCALES, type Locale } from "../../shared/copy/locale";

const loadCopy = (locale: Locale) => createCopy(readBundle(locales[locale], locale));

const record: Past = {
  n: 2, name: null, dream: "trade", done: { choice: 0 }, since: 0, until: 2 * 86_400_000,
  arrivals: 1, start: "salt", tone: 2, look: { ship: "plain", sail: "sail-plain", dye: null, grade: 1 },
  crew: [], heir: null, found: [], best: 0, grown: [], names: [], beaten: [], fought: null,
};

describe("프레임 표시 자료", () => {
  it("한국어 표시 자료를 다시 만들어도 사건 결과 번호와 한국어 화면은 같다", () => {
    const ko = loadCopy("ko");
    const original = testCopy();
    expect(ko.cat.events).toStrictEqual(original.cat.events);
    expect(ko.cat.ports).toStrictEqual(original.cat.ports);
    expect(ko.LINES).toStrictEqual(original.LINES);
    expect(ko.GUIDE).toStrictEqual(original.GUIDE);
    expect(ko.TALES).toStrictEqual(original.TALES);
    expect(storyOf(record, ko)).toEqual(storyOf(record, original));
  });

  it("영어 수량형을 표시 전 값으로 고르고 목록과 알림에 입력값을 그대로 넣는다", () => {
    const { T } = loadCopy("en");
    const title = "{n}$&<b></script>";
    expect([0, 1, 2, 1001].map(T.tag.supply)).toEqual(["0 supplies", "1 supply", "2 supplies", "1001 supplies"]);
    expect(T.notice.waiting(title, 0)).toContain(title);
    expect(T.list([title, "Salt"])).toBe(`${title}, Salt`);
  });

  it("이야기의 후보 번호는 그대로이며 기록 이름과 단복수를 각 언어로 표시한다", () => {
    const en = loadCopy("en"), ko = testCopy();
    const one = storyOf(record, en), many = storyOf({ ...record, arrivals: 2 }, en);
    expect(storyChoices(record)).toEqual([2, 1, 0, 0, 0, 0, 1, 0]);
    expect(one[0]).toContain("2 days");
    expect(one[7]).toMatch(/1 voyage\b/);
    expect(many[7]).toMatch(/2 voyages\b/);
    expect(storyOf(record, ko)[0]).toContain("2일");
    expect(en.story.line(0, 3, { port: "Blue Bay", elapsed: 1 })).toContain("a day");
    expect(en.story.line(5, 1, { gold: 1234 })).toContain("1,234 gold");
  });

  it("언어를 바꿔도 회고는 당시 이름을 쓰고, 한국어로 돌아와도 같은 줄을 뽑는다", () => {
    const at = "rapids", then = "Captain {n}<b>", now = "Other Bay";
    const former: Past = { ...record, found: [at], names: [{ id: at, name: then, cell: [0, 0] }] };
    const current: Past = { ...record, n: 3, names: [{ id: at, name: now, cell: [0, 0] }] };
    const original = storyOf(former, loadCopy("ko"), [former, current]);
    for (const locale of [...LOCALES.slice(1), "ko"] as const) {
      const lines = storyOf(former, loadCopy(locale), [former, current]);
      expect(lines[3]).toContain(then);
      expect(lines[3]).not.toContain(now);
      if (locale === "ko") expect(lines).toEqual(original);
    }
  });
});
