import { expect, it } from "vitest";
import { exhaustedName, placeNames } from "../../scripts/i18n/place-names";
import type { Value } from "../../shared/copy/patterns";

const pilot = () => new Map<string, Value>([
  ["names/0", "가람"], ["names/1", "나래"], ["names/2", "다솜"],
  ["naming/heads/0", "  별  "], ["discoveries/rapids/tail", " 여울  "],
  ["naming/last/0/0", " 해 "], ["naming/last/1/0", " 달 "], ["naming/last/2/0", " 밤 "], ["naming/lastTail", " 섬 "],
]);

it("언어에 따라 붙이고 원래 앞말 순서대로 교체한다", () => {
  const values = pilot();
  values.set("naming/heads/2", "낮");
  values.set("naming/heads/1", "빛");
  expect(placeNames("ko", values, []).get("rapids")).toEqual(["별 여울", "빛 여울", "낮 여울"]);
  expect(placeNames("en", values, [["rapids", 1, "  은하  "]]).get("rapids")).toEqual(["별 여울", "은하", "낮 여울"]);
  expect([...placeNames("zh-Hant", values, [["last/1", 0, "초승섬"]])]).toEqual([
    ["rapids", ["별여울", "빛여울", "낮여울"]], ["last/0", ["해섬"]], ["last/1", ["초승섬"]], ["last/2", ["밤섬"]],
  ]);
});

it("ja 지명과 소진 번호는 붙여 쓰며 교체와 중복도 확인한다", () => {
  const values = pilot();
  values.set("naming/heads/1", "달");
  const exceptions: [string, number, string][] = [["rapids", 1, "달섬"], ["rapids", -1, "파도섬"]];
  expect(placeNames("ja", values, exceptions).get("rapids")).toEqual(["별여울", "달섬"]);
  expect(exhaustedName("ja", values, exceptions, "rapids", new Set(["파도섬2", "파도섬3"]))).toBe("파도섬4");
  expect(() => placeNames("ja", values, [["rapids", 1, "별여울"]])).toThrow(/ja.*rapids\/1.*중복/);
  expect(() => placeNames("ja", values, [["rapids", -1, "가나다라마바"]])).toThrow(/ja.*rapids\/-1.*유효하지/);
});

it("장소별 마흔 개와 마지막 선택별 열두 개를 따로 대조한다", () => {
  const values = new Map<string, Value>();
  for (let i = 0; i < 40; i++) values.set(`naming/heads/${i}`, `별${i}`);
  for (let i = 0; i < 30; i++) values.set(`names/${i}`, `선장${i}`);
  for (const id of ["rapids", "sandbar", "paperbay", "shadow", "echo", "moonpool"]) values.set(`discoveries/${id}/tail`, "섬");
  values.set("naming/lastTail", "섬");
  for (let c = 0; c < 3; c++) for (let i = 0; i < 12; i++) values.set(`naming/last/${c}/${i}`, `별${i}`);
  const places = placeNames("en", values, []);
  expect([...places.values()].map((names) => names.length)).toEqual([40, 40, 40, 40, 40, 40, 12, 12, 12]);
  expect(places.get("moonpool")?.[39]).toBe("별39 섬");
  values.set("names/29", "선장0");
  expect(() => placeNames("en", values, [])).toThrow(/names\/29.*중복/);
});

it("여덟 글자는 통과하고 길이·NFC 중복·조각·줄바꿈·빈 모양을 거부한다", () => {
  const values = pilot();
  expect(placeNames("ko", values, [["rapids", 0, "가나다라마바사아"]]).get("rapids")).toEqual(["가나다라마바사아"]);
  for (const invalid of ["가나다라마바사아자", `가${"\u0301".repeat(32)}`, "가\n나", "\u3164\u200d\u2800"]) {
    expect(() => placeNames("en", values, [["rapids", 0, invalid]])).toThrow(/rapids.*0.*이름/);
  }
  values.set("names/1", "가람".normalize("NFD"));
  expect(() => placeNames("en", values, [])).toThrow(/names\/1.*중복/);
  values.set("names/1", "나래");
  values.set("naming/heads/1", "별".normalize("NFD"));
  expect(() => placeNames("en", values, [])).toThrow(/rapids.*1.*중복/);
});

it("공백 없이 이은 조각의 경계까지 NFC로 맞춘다", () => {
  const values = pilot();
  values.set("naming/heads/0", "\u1100");
  values.set("naming/heads/1", "달");
  values.set("discoveries/rapids/tail", "\u1161섬");
  expect(placeNames("zh-Hans", values, []).get("rapids")?.[0]).toBe("가섬");
  expect(() => placeNames("zh-Hans", values, [["rapids", 1, "가섬"]])).toThrow(/rapids.*1.*중복/);
});

it("존재하지 않거나 범위 밖인 교체, 두 소진 꼬리말을 거부한다", () => {
  const values = pilot();
  expect(() => placeNames("en", values, [["nap", 0, "별"]])).toThrow(/nap.*장소/);
  expect(() => placeNames("en", values, [["rapids", 40, "별"]])).toThrow(/rapids.*40.*번호/);
  expect(() => placeNames("en", values, [["last/2", 12, "별"]])).toThrow(/last\/2.*12.*번호/);
  expect(() => placeNames("en", values, [["rapids", 0, "{count}"]])).toThrow(/rapids.*0.*문장 자리/);
  expect(() => placeNames("en", values, [["rapids", -1, "{n}"]])).toThrow(/rapids.*-1.*문장 자리/);
  expect(() => placeNames("en", values, [["rapids", -1, "별"], ["rapids", -1, "달"]])).toThrow(/rapids.*-1.*중복/);
});

it("소진 시 2부터 첫 빈 번호를 쓰고 9와 99를 넘긴다", () => {
  const values = pilot();
  const exceptions: [string, number, string][] = [["rapids", -1, " 파도섬 "]];
  const names = placeNames("en", values, exceptions).get("rapids")!;
  const taken = new Set(names);
  const next = () => exhaustedName("en", values, exceptions, "rapids", taken);
  expect(next()).toBe("파도섬 2");
  for (let i = 2; i < 10; i++) taken.add(`파도섬 ${i}`);
  expect(next()).toBe("파도섬 10");
  for (let i = 10; i < 100; i++) taken.add(`파도섬 ${i}`);
  expect(next()).toBe("파도섬 100");
  expect(exhaustedName("zh-Hans", values, exceptions, "rapids", new Set(["파도섬2".normalize("NFD")]))).toBe("파도섬3");
  values.set("discoveries/rapids/tail", "가나다라마");
  expect(() => placeNames("en", values, [])).toThrow(/rapids.*-1.*이름/);
  expect(placeNames("en", values, exceptions).get("rapids")).toEqual(["별 가나다라마"]);
});
