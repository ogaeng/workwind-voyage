import { STORY, type Words } from "../content/story";
import type { StoryCopy } from "../copy/story";
import type { Past } from "../schema";
import { nameAt } from "./names";
import { rng } from "./rng";

function wordsOf({ cat, CREW_TEXT, SHIP_TEXT, story: { unknown } }: StoryCopy, p: Past, past: readonly Past[]): Words {
  let history: Past[] | undefined;
  return {
    port: (id) => cat.ports.find((port) => port.id === id)?.name ?? unknown.port,
    found: (id) => {
      history ??= [...past.filter((x) => x.n < p.n), p];
      return nameAt(history, id, p.n)?.name ?? cat.discoveries.find((d) => d.id === id)?.name ?? unknown.found;
    },
    crew: (id) => CREW_TEXT[id]?.name ?? unknown.crew,
    ship: (id) => SHIP_TEXT[id]?.name ?? unknown.ship,
  };
}

/** 각 자리에 뽑힌 후보의 원래 번호. 자리마다 난수를 한 번만 쓴다. */
export function storyChoices(p: Past): number[] {
  const fitting: number[] = [], fallback: number[] = [];
  return STORY.map((lines, slot) => {
    fitting.length = 0;
    fallback.length = 0;
    let anyMatch = false;
    for (let i = 0; i < lines.length; i++) {
      const { when, also } = lines[i], matches = when?.(p);
      if (when === undefined) fallback.push(i);
      if (matches) anyMatch = true;
      if (matches || also) fitting.push(i);
    }
    const pool = anyMatch ? fitting : fallback;
    return pool[Math.floor(rng(p.tone * 8 + slot)() * pool.length)];
  });
}

/** 지난 선장의 이야기. 찾은 곳은 그 선장 때의 이름으로 부른다. */
export function storyOf(p: Past, copy: StoryCopy, past: readonly Past[] = []): string[] {
  const words = wordsOf(copy, p, past);
  return storyChoices(p).map((index, slot) => copy.story.line(slot, index, STORY[slot][index].values?.(p, words)));
}
