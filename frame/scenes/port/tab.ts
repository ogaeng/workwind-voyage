import type { View } from "../../../shared/schema";
import { RULES } from "../../../shared/game/rules";
import type { Copy } from "../../copy";

export type PortView = NonNullable<View["port"]>;

/** 항구의 한 칸. leave는 다른 칸으로 옮길 때 불린다. */
export type Tab = { el: HTMLElement; update(v: View, port: PortView, online: boolean): void; leave?(): void };

type RepairKind = "ok" | "part" | "half" | "fixed" | "poor";
/** 지금 수리하면 낼 돈과 형편. 돈이 모자라면 되는 만큼만 고치고(part), 그래도 절반 아래면 절반까지는 거저다(half). */
export function repairPlan(v: View): { k: RepairKind; cost: number } {
  const need = RULES.hullMax - v.hull, points = Math.min(need, Math.floor(v.money / RULES.repairPrice));
  const cost = (points === 0 ? need : points) * RULES.repairPrice;
  if (need <= 0) return { k: "fixed", cost: 0 };
  if (v.hull + points < RULES.hullMax / 2) return { k: "half", cost: points * RULES.repairPrice };
  return { k: points === need ? "ok" : points > 0 ? "part" : "poor", cost };
}

/** 수리 단추 곁에 적을 말. 다 고칠 수 있으면 없다. */
export const repairNote = (k: RepairKind, { T }: Copy): string => ({ ok: "", part: T.port.repairPart, half: T.port.repairHalf, fixed: T.port.fixed, poor: T.port.poor })[k];
