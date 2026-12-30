import { MARKS, RULES } from "./rules";
import { standing } from "./rep";
import type { Cell, Game, Got, Hint, Mark, Sea } from "../schema";

type Spot = { id: string; cell: Cell };

/** 이 칸이 이야기와 모두 맞나. 아직 못 들은 것은 따지지 않는다. 항구가 있는 칸은 맞지 않는다. 규칙과 해도 화면이 함께 쓴다. */
export function fits(hint: Partial<Hint>, ports: readonly Spot[], marks: Sea["marks"], cell: Cell): boolean {
  const [x, y] = cell;
  // 항구가 있는 칸은 늘 아니다.
  for (const p of ports) if (p.cell[0] === x && p.cell[1] === y) return false;
  // 방향: 그 항구를 지나는 가로줄과 세로줄을 끼고 잰다. 위가 북쪽이다.
  if (hint.dir !== undefined) {
    const dir = hint.dir;
    const port = ports.find((p) => p.id === dir.port);
    if (port === undefined) return false;
    const [px, py] = port.cell;
    const side = dir.side;
    if (side === "ne" && !(x >= px && y <= py)) return false;
    if (side === "nw" && !(x <= px && y <= py)) return false;
    if (side === "se" && !(x >= px && y >= py)) return false;
    if (side === "sw" && !(x <= px && y >= py)) return false;
  }
  // 거리: 가로 차이와 세로 차이 가운데 큰 쪽. 가깝다·조금 멀다·아주 멀다.
  if (hint.dist !== undefined) {
    const dist = hint.dist;
    const port = ports.find((p) => p.id === dist.port);
    if (port === undefined) return false;
    const [px, py] = port.cell;
    const d = Math.max(Math.abs(x - px), Math.abs(y - py));
    const [near, far] = RULES.clue.near;
    const band = d <= near ? 0 : d <= far ? 1 : 2;
    if (band !== dist.band) return false;
  }
  // 표시: 그 칸의 표시와 같으면 맞는다.
  if (hint.mark !== undefined && marks[x + y * 8] !== hint.mark) return false;
  return true;
}

/** 숨은 섬마다의 세 이야기와 해도의 표시. isles의 순서대로 돌려준다. */
export function hintsFor(ports: readonly Spot[], isles: readonly Cell[], rand: () => number): { hints: Hint[]; marks: (Mark | null)[] } {
  const grid: Cell[] = Array.from({ length: 48 }, (_, i): Cell => [i % 8, Math.floor(i / 8)]);
  const near = RULES.clue.near;
  const sides = ["ne", "nw", "se", "sw"] as const;
  /** 원본을 고치지 않고 섞어 복사한다. */
  const mixed = <T>(items: T[]): T[] => {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  };

  // 방향과 거리는 난수를 쓰지 않는다. 섬마다 정한다.
  const stories: { dir: Hint["dir"]; dist: Hint["dist"] }[] = [];
  for (const cell of isles) {
    // 방향: 섬 칸이 맞고, 48칸 중 맞는 수가 aim[0]에 가장 가까운 항구×쪽. 차이가 같으면 칸이 많은 쪽, 그것도 같으면 먼저 나온 것.
    let dir: Hint["dir"] | null = null;
    let dirN = -1;
    let dirDiff = Infinity;
    for (const port of ports) {
      for (const side of sides) {
        const d: Hint["dir"] = { port: port.id, side };
        if (!fits({ dir: d }, ports, [], cell)) continue;
        let n = 0;
        for (const c of grid) if (fits({ dir: d }, ports, [], c)) n++;
        const diff = Math.abs(n - RULES.clue.aim[0]);
        if (diff < dirDiff || (diff === dirDiff && n > dirN)) { dirDiff = diff; dirN = n; dir = d; }
      }
    }
    // 거리: 항구마다 섬이 드는 띠 중, 방향과 겹친 칸 수가 aim[1]에 가장 가까운 것.
    let dist: Hint["dist"] | null = null;
    let distN = -1;
    let distDiff = Infinity;
    for (const port of ports) {
      const gap = Math.max(Math.abs(cell[0] - port.cell[0]), Math.abs(cell[1] - port.cell[1]));
      const band: Hint["dist"]["band"] = gap <= near[0] ? 0 : gap <= near[1] ? 1 : 2;
      const t: Hint["dist"] = { port: port.id, band };
      let n = 0;
      for (const c of grid) if (fits({ dir: dir!, dist: t }, ports, [], c)) n++;
      const diff = Math.abs(n - RULES.clue.aim[1]);
      if (diff < distDiff || (diff === distDiff && n > distN)) { distDiff = diff; distN = n; dist = t; }
    }
    stories.push({ dir: dir!, dist: dist! });
  }

  // 표시를 정한다. 끝났을 때 조건이 맞을 때까지 다시 섞는다.
  let marks: (Mark | null)[] = [];
  let isleMarks: Mark[] = [];
  for (let round = 0; ; round++) {
    if (round >= 200) throw new Error("표시를 200번 안에 못 정했다");
    marks = Array.from({ length: 48 }, (): Mark | null => null);
    // 섬 표시: MARKS를 섞어 여섯 섬에 다섯 가지가 모두 나오게 준다(여섯째는 첫째와 같은 것). 섬끼리 셋 이상 겹치면 섬 표시부터 다시 섞는다.
    let settled = false;
    for (let tries = 0; !settled; tries++) {
      if (tries >= 200) throw new Error("섬 표시를 200번 안에 못 정했다");
      const order = mixed([...MARKS]);
      isleMarks = [...order, order[0]];
      settled = true;
      for (let i = 0; i < isles.length; i++) {
        let n = 1;  // 섬 자기 칸도 겹친다.
        for (let j = 0; j < isles.length; j++) {
          if (j !== i && isleMarks[j] === isleMarks[i] && fits({ dir: stories[i].dir, dist: stories[i].dist }, ports, [], isles[j])) n++;
        }
        if (n >= 3) { settled = false; break; }
      }
    }
    for (let i = 0; i < isles.length; i++) marks[isles[i][0] + isles[i][1] * 8] = isleMarks[i];
    // 나머지 표시: 항구도 섬도 아닌 칸을 섞어 합이 22칸이 될 때까지 하나씩 놓는다. 종류는 MARKS를 차례로 돌려 가며 정한다. 어느 섬이든 둘을 넘으면 다른 종류를 대 보고, 다섯 다 안 되면 비운다.
    const taken = new Set<string>();
    for (const p of ports) taken.add(p.cell.join());
    for (const c of isles) taken.add(c.join());
    const free = mixed(grid.filter((c) => !taken.has(c.join())));
    const region: boolean[][] = stories.map((s) => grid.map((c) => fits({ dir: s.dir, dist: s.dist }, ports, [], c)));
    const count: number[] = isles.map((_, i) => {
      let n = 0;
      for (const c of grid) if (fits({ ...stories[i], mark: isleMarks[i] }, ports, marks, c)) n++;
      return n;
    });
    let placed = isles.length;
    let turn = 0;
    for (const cell of free) {
      if (placed >= 22) break;
      const idx = cell[0] + cell[1] * 8;
      let chosen: Mark | null = null;
      for (let step = 0; step < MARKS.length; step++) {
        const kind = MARKS[(turn + step) % MARKS.length];
        let bad = false;
        for (let i = 0; i < isles.length; i++) {
          if (kind === isleMarks[i] && region[i][idx] && count[i] >= 2) { bad = true; break; }
        }
        if (!bad) { chosen = kind; break; }
      }
      if (chosen !== null) {
        marks[idx] = chosen;
        placed++;
        for (let i = 0; i < isles.length; i++) if (chosen === isleMarks[i] && region[i][idx]) count[i]++;
      }
      turn++;
    }
    // 끝났을 때 표시는 18칸에서 26칸, 종류마다 셋 이상이어야 한다.
    const total = marks.filter((m) => m !== null).length;
    if (total >= 18 && total <= 26 && MARKS.every((m) => marks.filter((k) => k === m).length >= 3)) break;
  }

  const hints: Hint[] = isles.map((_, i) => ({ ...stories[i], mark: isleMarks[i] }));
  return { hints, marks };
}

/** 해도 안의 칸인가. 가로 여덟, 세로 여섯이다. */
export function inChart([x, y]: Cell): boolean {
  return x >= 0 && x < 8 && y >= 0 && y < 6;
}

/** 아직 들을 수 있는 섬 이야기: 먼 바다의 발견물 중 이야기가 있고, 못 찾았고, 셋을 다 듣지 않은 것. g.sea.discoveries의 순서대로. */
export function heardable(g: Game): string[] {
  return g.sea.discoveries.filter((d) => d.region === "far" && d.hint !== undefined && !g.found.includes(d.id) && (g.clues[d.id] ?? 0) < 3).map((d) => d.id);
}

/** 다음 이야기의 수. */
function stepOf(n: number): 1 | 2 | 3 {
  return n <= 1 ? 1 : n === 2 ? 2 : 3;
}

/** 숨은 섬 이야기 하나를 듣는다. 들을 것이 없으면 받은 g. */
export function giveClue(g: Game, r: () => number): Game {
  const all = heardable(g);
  if (all.length === 0) return g;
  const heard = all.filter((id) => id in g.clues);
  const fresh = all.filter((id) => !(id in g.clues));
  // 듣던 것(1이나 2)과 처음 듣는 것(0)이 다 있으면 난수 하나로 나눈다. 한쪽만 있으면 그쪽이다.
  let pool = heard;
  if (heard.length > 0 && fresh.length > 0) pool = r() < RULES.clue.same ? heard : fresh;
  else if (fresh.length > 0) pool = fresh;
  const id = pool[Math.floor(r() * pool.length)];
  return { ...g, clues: { ...g.clues, [id]: stepOf((g.clues[id] ?? 0) + 1) } };
}

/** 이야기를 듣기 앞뒤를 견주어 무엇을 들었나. 못 들었으면 빈 것. */
export function clueGot(before: Game, after: Game): Pick<Got, "clue"> {
  for (const id of Object.keys(after.clues)) {
    const n = after.clues[id];
    if (n > (before.clues[id] ?? 0)) return { clue: { id, step: n } };
  }
  return {};
}

/** 주점에서 섬 이야기를 듣는 값. 등대지기회와 우호나 한식구면 싸다. */
export function cluePrice(g: Pick<Game, "rep">): number {
  const st = standing(g.rep.lamp);
  return st === "warm" || st === "kin" ? RULES.clue.price * RULES.clue.warm : RULES.clue.price;
}

/** 지금 정박한 주점의 섬 이야기. 먼 바다의 항구가 아니거나 등급 3 전이면 null. */
export function clueAt(g: Game): { price: number; state: "ask" | "asked" | "done" } | null {
  if (g.place.at !== "port" || g.grade < 3) return null;
  const from = g.place.port;
  const sp = g.sea.ports.find((p) => p.id === from);
  if (sp === undefined || sp.region !== "far") return null;
  const state = heardable(g).length === 0 ? "done" : g.place.asked === true ? "asked" : "ask";
  return { price: cluePrice(g), state };
}

/** 돈을 내고 섬 이야기를 듣는다. clueAt이 ask이고 돈이 될 때만. 못 하면 받은 g. */
export function askClue(g: Game, r: () => number): Game {
  if (g.place.at !== "port") return g;
  const at = clueAt(g);
  if (at === null || at.state !== "ask" || g.money < at.price) return g;
  const heard = giveClue(g, r);
  // heard의 정박은 g와 같은 항구다(giveClue는 정박을 바꾸지 않는다).
  return { ...heard, money: heard.money - at.price, place: { ...g.place, asked: true } };
}
