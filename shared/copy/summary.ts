import type { Locale } from "./locale";
import { patternFor, type Value } from "./patterns";
import { createFormatter, type ReadText } from "./format";
import { createLabels, createNotice } from "./text";
import type { PortId } from "../schema";
import { summaries } from "../generated/summary";

type Notice = "waiting" | "done" | "asking";
type Problem = "broken" | "newer" | "unsaved" | "retire" | "offline";
type StaticKey = "appName" | "openVoyage" | "openVoyageTab" | "untitled" | "buttons/reopen"
  | `problem/${Problem}` | "label/somePort" | "label/fighting"
  | "notice/confirm" | "notice/partial" | "notice/prefsFailed" | "notice/unavailable";
type PatternKey = "label/sailing" | "label/offPort" | "label/docked" | "label/arrived"
  | "notice/anonymous" | `notice/${Notice}/${"only" | "more"}`;

export type SummarySource = {
  ports: readonly Readonly<{ id: PortId; name: string; dim: string; shortName?: string; shortDim?: string }>[];
  events: readonly Readonly<{ id: string; pill: string; shortPill?: string }>[];
  text: Readonly<Record<StaticKey, string> & Record<PatternKey, Value>>;
};

export type VoyageSummary = Pick<SummarySource, "ports" | "events"> & { T: {
  appName: string;
  openVoyage: string;
  openVoyageTab: string;
  untitled: string;
  buttons: { reopen: string };
  label: {
    sailing(port: string, minutes: number): string;
    offPort(port: string): string;
    docked(port: string): string;
    somePort: string;
    arrived(port: string): string;
    fighting: string;
  };
  notice: Readonly<Record<Notice, (title: string, count: number) => string>> & {
    anonymous(id: string): string;
    confirm: string;
    partial: string;
    prefsFailed: string;
    unavailable: string;
  };
  problem: Readonly<Record<Problem, string>>;
} };

function localize({ ports, events, text }: SummarySource): VoyageSummary {
  const { render } = createFormatter();
  const read: ReadText = (key, values = {}, counts = values) => {
    const path = key.slice(3) as StaticKey | PatternKey;
    if (!Object.hasOwn(text, path)) throw new Error(`Missing summary copy: ${key}`);
    return render(patternFor(text[path], counts), values);
  };
  return { ports, events, T: {
    appName: text.appName,
    openVoyage: text.openVoyage,
    openVoyageTab: text.openVoyageTab,
    untitled: text.untitled,
    buttons: { reopen: text["buttons/reopen"] },
    label: createLabels(read),
    notice: createNotice(read),
    problem: {
      broken: text["problem/broken"],
      newer: text["problem/newer"],
      unsaved: text["problem/unsaved"],
      retire: text["problem/retire"],
      offline: text["problem/offline"],
    },
  } };
}

const cache: Partial<Record<Locale, VoyageSummary>> = {};

export function summaryFor(locale: Locale): VoyageSummary {
  return cache[locale] ??= localize(summaries[locale]);
}
