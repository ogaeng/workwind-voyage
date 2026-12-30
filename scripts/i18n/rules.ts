import type { Catalog, RuleCatalog } from "../../shared/content/types";

export function rulesOf(cat: Catalog): RuleCatalog {
  return {
    ports: cat.ports.map(({ name, dim, text, again, person, ...rule }) => rule),
    discoveries: cat.discoveries.map(({ name, tale, tail, text, again, ...rule }) => rule),
    events: cat.events.map(({ pill, text, choices, ...rule }) => ({
      ...rule,
      choices: choices.map(({ label, outcomes, ...choice }) => ({
        ...choice,
        outcomes: outcomes.map(({ text, ...outcome }) => outcome),
      })),
    })),
    tellers: cat.tellers.map(({ id, lie }) => ({ id, lie })),
    jobs: cat.jobs.map(({ ask, thanks, ...rule }) => rule),
    naming: { heads: { length: cat.naming.heads.length }, last: cat.naming.last, lastTail: cat.naming.lastTail },
  };
}
