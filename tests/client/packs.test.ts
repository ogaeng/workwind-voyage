import { expect, it } from "vitest";
import { createPacks } from "../../client/packs";
import type { Pack } from "../../shared/schema";

const settle = () => new Promise<void>((r) => setTimeout(r, 0));
/** 부른 묶음과 보낸 글을 적는다. fail이 참인 동안은 실패한다. */
function rig() {
  const calls: Pack[] = [], posted: string[] = [], state = { fail: false };
  const packs = createPacks(
    (pack) => { calls.push(pack); return state.fail ? Promise.reject(new Error("끊김")) : Promise.resolve({ json: `${pack}!` }); },
    (json) => posted.push(json),
  );
  return { packs, calls, posted, state };
}

it("한 번 받은 묶음은 다시 부르지 않고, 화면이 새로 뜨면 기억한 것을 보낸다", async () => {
  const { packs, calls, posted } = rig();
  packs.send("near"); packs.send("near"); await settle();
  expect([calls, posted]).toEqual([["near"], ["near!"]]);
  packs.send("near"); expect([calls, posted]).toEqual([["near"], ["near!", "near!"]]);
});
it("못 받은 묶음은 다시 불러 받고, 받은 뒤에는 되풀이하지 않는다", async () => {
  const { packs, calls, posted, state } = rig();
  state.fail = true; packs.send("fog"); await settle();
  expect(posted).toEqual([]);
  packs.retry("fog"); await settle();
  state.fail = false; packs.retry("fog"); await settle();
  packs.retry("fog"); await settle();
  expect([calls, posted]).toEqual([["fog", "fog", "fog"], ["fog!"]]);
});
it("부르는 중에는 겹쳐 부르지 않고, 두 묶음은 서로 막지 않는다", async () => {
  const { packs, calls, posted } = rig();
  packs.send("near"); packs.retry("near"); packs.send("fog"); await settle();
  expect([calls, posted]).toEqual([["near", "fog"], ["near!", "fog!"]]);
});
