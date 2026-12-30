import { randomUUID } from "node:crypto";
import { situation } from "../shared/game/situation";
import type { View } from "../shared/schema";
import { encodeState, type Part } from "./chunks";
import type { Snapshot, Stamp } from "./protocol";

type Context = { situation: string; notices: Map<string, number>; online: boolean };
export function createPublisher(post: (stamp: Stamp) => void) {
  const epoch = randomUUID();
  const history = new Map<number, Context>();
  const clients = new Map<string, { id: number; seq: number }>();
  type Transfer = { snapshot: Snapshot; parts?: Part[] };
  const transfers = new Map<string, { transfer: Transfer; expires: number }>();
  let current: Snapshot | undefined, transfer: Transfer | undefined;
  let seq = 0,
    timer: ReturnType<typeof setTimeout> | undefined;
  let saver: boolean | null = null;
  function notify() {
    if (!current) return;
    timer ??= setTimeout(() => {
      timer = undefined;
      post(current!.stamp);
    }, 100);
  }
  function update(view: View, online: boolean, partial: boolean) {
    const previous = history.get(seq);
    const stamp = { epoch, seq: ++seq };
    const notices = new Map<string, number>();
    for (const n of view.notices)
      if (n.kind === "done") {
        notices.set(n.agentId, previous?.notices.get(n.agentId) ?? seq);
      }
    history.set(seq, { situation: situation(view), notices, online });
    history.delete(seq - 64);
    for (const [id, record] of clients) if (!history.has(record.seq)) clients.delete(id);
    if (view.problem?.kind === "broken") view = { ...view, problem: { kind: "broken", path: "" } };
    current = { stamp, view, online, partial, saver };
    transfer = { snapshot: current };
    if (transfers.size) {
      const now = Date.now();
      for (const [id, entry] of transfers) if (entry.expires <= now) transfers.delete(id);
    }
    notify();
  }
  return {
    epoch,
    update,
    notify,
    snapshot: () => current,
    setSaver(value: boolean) {
      if (saver === value) return;
      saver = value;
      if (current) update(current.view, current.online, current.partial);
    },
    head: () => current?.stamp ?? null,
    begin(panel: string) {
      if (!transfer) return null;
      transfers.set(panel, { transfer, expires: Date.now() + 5000 });
      return transfer.snapshot.stamp;
    },
    part(stamp: Stamp, index: number, panel?: string) {
      if (stamp.epoch !== epoch) return null;
      const entry = panel === undefined ? undefined : transfers.get(panel);
      const source =
        entry && entry.expires > Date.now() && entry.transfer.snapshot.stamp.seq === stamp.seq
          ? entry.transfer
          : stamp.seq === seq
            ? transfer
            : undefined;
      if (!source) return null;
      source.parts ??= encodeState(source.snapshot);
      return source.parts[index] ?? null;
    },
    accept({ stamp, clientId, requestId }: { stamp: Stamp; clientId: string; requestId: number }) {
      const context = history.get(stamp.seq);
      if (
        stamp.epoch !== epoch ||
        !context?.online ||
        !current?.online ||
        requestId <= (clients.get(clientId)?.id ?? 0)
      )
        return null;
      clients.set(clientId, { id: requestId, seq });
      return context;
    },
    matches: (id: string, token?: number) => token !== undefined && history.get(seq)?.notices.get(id) === token,
    stop: () => clearTimeout(timer),
  };
}
