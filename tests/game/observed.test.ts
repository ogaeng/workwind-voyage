import { expect, it } from "vitest";
import { emptyClock } from "../../shared/game/clock";
import { observed, type Sample, type Observation } from "../../shared/game/observed";
export const row = (id: string, since: number | null, state: Sample["state"] = "work"): Sample => ({
  id,
  scope: "w",
  since,
  state,
  marker: since === null ? null : `${state}:${since}`,
  notifyEnd: state === "end",
  label: id,
});
function run() {
  let clock = emptyClock(0),
    sum = 0;
  return (at: number, rows: Sample[], continuity: Observation["continuity"] = "live") => {
    const t = observed(clock, { at, rows, continuity, partial: false });
    clock = t.clock;
    sum += t.slices.reduce((s, x) => s + x.ms, 0);
    return { ...t, sum };
  };
}
it("조회 도중 받은 원격 종료는 이번 경계까지, 다음 회차에 나머지만 센다", () => {
  const tick = run();
  tick(0, [row("a", null)], "initial");
  const next = { ...row("a", null), stopAt: 35000 };
  expect(tick(30000, [next]).sum).toBe(30000);
  expect(tick(40000, [next]).sum).toBe(35000);
  expect(tick(45000, [row("a", null)]).sum).toBe(40000);
});
it("겹친 작업은 한 번만 세고 도움은 둘 다 남긴다", () => {
  for (const overlap of [false, true]) {
    const tick = run();
    tick(0, [row("a", 0)], "initial");
    const t = tick(20000, [row("a", 20000, "wait"), ...(overlap ? [row("b", 10000)] : [])]);
    if (overlap) expect(t.slices.at(-1)?.agents).toEqual(["a", "b"]);
    tick(50000, [row("a", 50000), ...(overlap ? [row("b", 30000, "end")] : [])]);
    expect(tick(70000, [row("a", 50000)]).sum).toBe(overlap ? 50000 : 40000);
  }
});
it.each([true, false])("한 조회 사이의 대기 두 번을 재개 근거에 따라 나눈다: %s", (resumed) => {
  const tick = run();
  tick(0, [row("a", 0)], "initial");
  const t = tick(40000, [
    {
      ...row("a", 30000, "wait"),
      transitions: [
        { at: 10000, state: "wait" },
        ...(resumed ? [{ at: 20000, state: "work" as const }] : []),
        { at: 30000, state: "wait" },
      ],
    },
    row("b", 25000),
  ]);
  expect(t.clock.agents.a.workedMs).toBe(resumed ? 20000 : 10000);
  expect(t.sum).toBe(resumed ? 30000 : 25000);
});
it.each(["live", "recover"] as const)("지난 경계 뒤에 받은 대기와 충돌하는 시작 시각을 쓰지 않는다: %s", (continuity) => {
  const tick = run();
  tick(0, [row("a", 0)], "initial");
  tick(15000, [row("a", 0)]);
  const t = tick(40000, [{ ...row("a", 0), transitions: [{ at: 10000, state: "wait" }] }], continuity);
  expect(t.sum).toBe(15000);
  expect(tick(45000, [row("a", 0)]).sum).toBe(20000);
});
it("대기 전 시각, 빠진 행, 시계 역행은 소급하지 않는다", () => {
  const tick = run();
  tick(100, [row("a", 0, "wait")], "initial");
  expect(tick(200, [row("a", 0)]).sum).toBe(0);
  expect(tick(300, [row("a", 0)]).sum).toBe(100);
  expect(tick(50, [row("a", 0)]).clock.at).toBe(300);
  tick(400, []);
  expect(tick(500, [row("a", 0)]).sum).toBe(100);
});
for (const reason of ["절전", "종료", "앱", "일꾼", "지연", "조회"])
  for (const ms of [120000, 120001, 28800000])
    for (const kind of ["동일", "새로", "불명", "대기"]) {
      it(`${reason} ${ms} ${kind}`, () => {
        const tick = run(),
          reset = reason === "절전" || reason === "종료";
        tick(0, [row("a", kind === "불명" ? null : 0)], "initial");
        const next = row(
          "a",
          kind === "불명" ? null : kind === "새로" ? ms - 20000 : 0,
          kind === "대기" ? "wait" : "work",
        );
        expect(tick(ms, [next], reset ? "reset" : "recover").sum).toBe(
          reset || ms > 120000 ? 0 : kind === "동일" ? ms : kind === "새로" ? 20000 : 0,
        );
      });
    }
