import type { GoodId, Job, PortId, View } from "../schema";
import { RULES } from "./rules";

/** 맡은 의뢰의 지금 형편. */
export type JobState =
  | { k: "hand"; either: boolean } // 지금 정박한 항구에서 건넬 수 있다. either: 같은 물건을 찾는 여기 의뢰를 모두 건네기에는 모자라다
  | { k: "ready" } // 물건을 다 모았다. 다른 곳에 있다
  | { k: "gather"; have: number } // 모자라다. have는 이 의뢰 몫으로 센 수
  | { k: "carry" } // 나르기·태워주기·심부름: 입항하면 저절로 끝난다
  | { k: "hunt" }; // 현상금
export type JobRow = { job: Job; state: JobState };

/** 맡은 의뢰와 심부름을 형편과 함께 돌려준다. 의뢰 객체는 받은 그대로다. at을 주면 거기로 간다고 본다. */
export function jobRows(v: View, at?: PortId): JobRow[] {
  const here = at ?? v.port?.id ?? v.sea?.to;
  const real = (good: GoodId): number => v.goods[good] ?? 0;
  // 같은 물건을 찾는 의뢰에 나눈 몫. 가는(또는 정박한) 항구의 의뢰가 먼저 갖고, 그 안에서는 다 채울 수 있는 의뢰가 먼저다.
  // 넷과 둘을 찾는데 둘뿐이면 둘짜리를 끝낼 수 있다. 맡은 차례로만 나누면 그것을 놓친다.
  const left: Partial<Record<GoodId, number>> = {};
  const shares = new Map<Job, number>();
  const allot = (jobs: Job[], whole: boolean): void => {
    for (const j of jobs) {
      if (j.kind !== "fetch" || j.good === null || shares.has(j)) continue;
      const more = left[j.good] ?? real(j.good);
      if (whole && more < j.count) continue;
      const use = Math.min(more, j.count);
      left[j.good] = more - use;
      shares.set(j, use);
    }
  };
  for (const jobs of [v.jobs.filter((j) => j.to === here), v.jobs.filter((j) => j.to !== here)]) {
    allot(jobs, true);
    allot(jobs, false);
  }
  // 이 항구에서 건넬 수 있는 의뢰의 개수를 물건마다 합친다.
  const sums: Partial<Record<GoodId, number>> = {};
  if (v.port !== null) {
    for (const j of v.jobs) {
      if (j.kind !== "fetch" || j.good === null || j.to !== v.port.id || real(j.good) < j.count) continue;
      sums[j.good] = (sums[j.good] ?? 0) + j.count;
    }
  }
  const stateOf = (j: Job): JobState => {
    if (j.kind === "hunt") return { k: "hunt" };
    if (j.kind !== "fetch") return { k: "carry" };
    if (j.good === null) return { k: "gather", have: 0 };
    // 건넬 수 있는지는 나눈 몫이 아니라 실제로 가진 수로 본다.
    if (v.port !== null && j.to === v.port.id && real(j.good) >= j.count) return { k: "hand", either: (sums[j.good] ?? 0) > real(j.good) };
    const have = shares.get(j) ?? 0;
    return have >= j.count ? { k: "ready" } : { k: "gather", have };
  };
  // 차례: 건넬 수 있는 것 → 바다에서 이번 입항에 끝나는 것 → 나머지. 심부름은 언제나 맨 뒤.
  const hands: JobRow[] = [], near: JobRow[] = [], rest: JobRow[] = [];
  const seaTo = v.port === null ? v.sea?.to : undefined;
  for (const j of v.jobs) {
    const st = stateOf(j), row: JobRow = { job: j, state: st };
    if (st.k === "hand") hands.push(row);
    else if (seaTo !== undefined && j.to === seaTo && (st.k === "carry" || st.k === "ready")) near.push(row);
    else rest.push(row);
  }
  const rows = [...hands, ...near, ...rest];
  if (v.errand !== null) rows.push({ job: v.errand, state: { k: "carry" } });
  return rows;
}

/** 그 항구로 가면 할 의뢰. 끝낼 수 있는 것 → 모자라는 것 → 현상금. */
export function jobsAt(v: View, to: PortId): JobRow[] {
  const rows = jobRows(v, to).filter((r) => r.job.to === to);
  const done = rows.filter((r) => r.state.k === "hand" || r.state.k === "ready" || r.state.k === "carry");
  const gather = rows.filter((r) => r.state.k === "gather");
  const hunt = rows.filter((r) => r.state.k === "hunt");
  return [...done, ...gather, ...hunt];
}

/** 그 항구에 닿으면 끝낼 수 있는 의뢰. 모자라는 것과 현상금은 뺀다. 차례는 jobsAt 그대로다. */
export function dueAt(v: View, to: PortId): JobRow[] {
  return jobsAt(v, to).filter((r) => r.state.k !== "gather" && r.state.k !== "hunt");
}

/** 이 물건의 시세(파는 값)가 가장 낮던 항구. 값이 같으면 더 최근에 본 곳. 다른 항구는 메모로, 지금 정박한 항구는 지금 파는 값으로 견준다. */
export function lowMemo(v: View, good: GoodId): { to: PortId; n: number } | null {
  const seen: { to: PortId; sell: number; n: number }[] = [];
  if (v.port !== null) {
    const g = v.port.goods.find((x) => x.good === good);
    if (g !== undefined) seen.push({ to: v.port.id, sell: g.sell, n: v.arrivals });
  }
  for (const p of v.ports) {
    if (p.id === v.port?.id || p.memo === null) continue;
    const sell = p.memo.sell[good];
    if (sell !== undefined) seen.push({ to: p.id, sell, n: p.memo.n });
  }
  let best: (typeof seen)[number] | null = null;
  for (const c of seen) if (best === null || c.sell < best.sell || (c.sell === best.sell && c.n > best.n)) best = c;
  return best === null ? null : { to: best.to, n: best.n };
}

/** 단추에 붙는 알림: 지금 건넬 수 있는 의뢰, 절반 아래 선체, 사기 0인 선원. */
export function alertsOf(v: View): { jobs: boolean; hull: boolean; mates: boolean; dream: boolean } {
  return {
    jobs: jobRows(v).some((r) => r.state.k === "hand"),
    hull: v.hull < RULES.hullMax / 2,
    mates: v.crew.some((m) => m.aboard && m.mood === 0),
    dream: v.captain.me !== null && v.captain.me.done.seen !== true, // 꿈을 이룬 것을 아직 선장 칸에서 보지 않았다
  };
}
