import type { TRIPS } from "../game/rules";
import type { ReadText } from "./format";

/** 항해 재주. n은 TRIPS의 값. */
export function createTripText(read: ReadText): Record<keyof typeof TRIPS, (n: number) => string> {
  return {
    speed: (n) => read("trip/speed", { percent: Math.round(n * 100) }),
    supply: (n) => read("trip/supply", { supplies: n }),
    bounty: (n) => read("trip/bounty", { percent: Math.round((n - 1) * 100) }),
    scare: (n) => read(n >= 0.5 ? "trip/scare/half" : "trip/scare/little"),
    cheer: (n) => read(n >= 5 ? "trip/cheer/none" : "trip/cheer/less"),
    mend: (n) => read("trip/mend", { hull: n }),
    price: (n) => read("trip/price", { percent: Math.round(n * 100) }),
    pay: (n) => read("trip/pay", { percent: Math.round((n - 1) * 100) }),
  };
}
