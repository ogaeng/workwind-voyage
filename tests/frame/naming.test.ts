// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env, Page, Scene } from "../../frame/app";
import { createCopy } from "../../frame/copy";
import { readBundle } from "../../shared/copy/bundle";
import { language } from "../../shared/generated/language";
import { locales } from "../../server/generated/locales";
import { chartScene } from "../../frame/scenes/chart";
import { lastScene } from "../../frame/scenes/last";
import { logScene } from "../../frame/scenes/log";
import { seaScene } from "../../frame/scenes/sea";
import { LINES } from "../../shared/content/lines";
import { namesFor } from "../../shared/copy/place";
import { applyAction } from "../../shared/game/act";
import { LAST_ISLE } from "../../shared/game/names";
import { storyOf } from "../../shared/game/story";
import { makeView } from "../../shared/game/view";
import type { Action, Cell, Game, Past, View } from "../../shared/schema";
import { T } from "../../shared/text";
import { captain, event } from "../helpers/game";
import { atOff, offCatalog as cat, offGame, offSea } from "../helpers/off";
import { testEnv } from "./env";

const N = T.naming, looks = (id: string) => cat.discoveries.find((d) => d.id === id)!.name;
let g: Game, past: Past[], codex: string[], el: HTMLElement, scene: Scene, sent: Action[], page: Page | null, ok: boolean, answers: boolean;
/** 보낸 행동을 진짜 규칙으로 풀어 화면에 돌려준다. */
let env: Env;
const view = (): View => makeView(g, { cat, blowing: false, codex, notices: [], problem: null, captains: past });
const show = (online = true): void => scene.update(view(), online);
const use = (s: (env: Env) => Scene): void => { scene?.destroy(); scene = s(env); el = scene.el; document.body.replaceChildren(el); show(); };
const q = (sel: string) => [...el.querySelectorAll<HTMLButtonElement>(sel)].filter((e) => !e.closest("[hidden]"));
const btn = (act: string) => q(`[data-act="${act}"]`)[0];
const press = async (act: string, i = 0): Promise<void> => { q(`[data-act="${act}"]`)[i].click(); await Promise.resolve(); };
const picks = () => q('[data-act="namePick"]').map((b) => b.textContent!);
const options = (at: string): string[] => { const v = view(); return namesFor(v, v.naming.find((e) => e.at === at)!, env.copy); };
const box = () => q("[data-nameplace]")[0];
const type = (s: string): HTMLInputElement => { const i = q("[data-nameplace] input")[0] as unknown as HTMLInputElement; i.value = s; i.dispatchEvent(new Event("input")); return i; };
const nm = (id: string, cell: Cell | null, name: string) => ({ id, cell, name });
const me = (names: Past["names"] = [], n = 1, dream: "chart" | "trade" = "chart") => captain({ n, dream, names });
const pastOf = (n: number, name: string, names: Past["names"]): Past => ({ ...makeView(offGame({ captain: captain({ n, name, dream: "chart", done: { choice: 0 }, names }) }), { cat, blowing: false, codex: [], notices: [], problem: null }).captain.me!, names });
/** 여울을 막 찾은 바다. */
const landed = (over: Partial<Game> = {}): Game => offSea("o-land", { to: "starnet", explore: [4, 0], events: [event({ id: "o-land", state: "done", choice: 0, outcome: 0, got: { found: "rapids" } })] }, { found: ["rapids"], captain: me(), ...over });

beforeEach(() => {
  g = landed(); past = []; codex = ["rapids"]; sent = []; page = "blank"; ok = answers = true;
  env = testEnv({ act: (a) => { if (!ok) return false; sent.push(a); if (answers) { g = applyAction(g, a, g.revision, { cat, now: 9, past }); queueMicrotask(() => show()); } return true; }, region: () => page }, cat);
});
afterEach(() => { vi.useRealTimers(); scene.destroy(); });

describe("발견 화면", () => {
  const at = (over: Partial<Game> = {}): void => { g = landed(over); use(seaScene()); };
  it("제목 옆의 단추를 누르면 후보 셋이 글 자리에 들어선다. 누르면 바로 적히고 제목이 바뀐다", async () => {
    at(); expect(el.textContent).toContain(looks("rapids")); expect(box()).toBeUndefined();
    await press("nameOpen"); expect(picks()).toEqual(options("rapids").slice(0, 3)); expect(document.activeElement).toBe(q('[data-act="namePick"]')[0]);
    const name = picks()[1]; await press("namePick", 1);
    expect(sent).toEqual([{ type: "name", at: "rapids", name }]); expect(box()).toBeUndefined(); expect(q("h2").map((e) => e.textContent)).toContain(name); expect(btn("nameOpen")).toBeUndefined(); expect(el.textContent).toContain(LINES.named[0]);
  });
  it("답을 기다리는 동안 브라우저가 초점을 놓아도, 적히면 새 이름이 적힌 제목으로 온다", async () => {
    at(); answers = false; await press("nameOpen"); const name = picks()[0]; await press("namePick"); const out = document.body.appendChild(document.createElement("button")); out.focus(); out.remove(); expect(el.contains(document.activeElement)).toBe(false);
    g = applyAction(g, sent[0], g.revision, { cat, now: 9, past }); show(); expect(document.activeElement?.tagName).toBe("H2"); expect(document.activeElement?.textContent).toBe(name);
  });
  it("미루면 글이 돌아오고, 다시 열 수 있다", async () => {
    at(); await press("nameOpen"); await press("nameLater"); expect(box()).toBeUndefined(); expect(document.activeElement).toBe(btn("nameOpen")); expect(sent).toEqual([]); await press("nameOpen"); expect(box()).toBeDefined();
  });
  it("다른 꿈의 선장과 이름 셋을 다 적은 선장에게는 묻지 않는다", () => {
    at({ captain: me([], 1, "trade") }); expect(btn("nameOpen")).toBeUndefined();
    at({ captain: me([nm("sandbar", [7, 1], "가"), nm("shadow", [3, 3], "나"), nm("paperbay", [0, 4], "다")]), found: ["rapids", "sandbar", "shadow", "paperbay"] }); expect(btn("nameOpen")).toBeUndefined();
  });
  it("물려받은 곳은 누가 지었는지 말하고, 그대로 두거나 새로 짓는다", async () => {
    past = [pastOf(1, "물마루", [nm("rapids", [4, 0], "늦잠여울")])];
    at({ captain: me([], 2) }); for (const s of ["늦잠여울", T.offmap.by("물마루"), LINES.offKept]) expect(el.textContent).toContain(s);
    await press("nameOpen"); expect(picks()).toEqual([]); expect(btn("nameKeep").textContent).toContain("늦잠여울"); expect(document.activeElement).toBe(btn("nameKeep"));
    await press("nameFresh"); expect(picks()).toHaveLength(3); await press("nameLater"); await press("nameOpen"); await press("nameKeep");
    expect(sent).toEqual([{ type: "name", at: "rapids", name: "늦잠여울" }]); expect(view().captain.names).toHaveLength(1); expect(btn("nameOpen")).toBeUndefined();
  });
});

describe("해도에서 짓고 고친다", () => {
  const at = (over: Partial<Game> = {}, id = "rapids"): void => { g = atOff("starnet", { found: ["rapids", "shadow"], captain: me(), ...over }); use(chartScene()); q(`[data-place="${id}"]`)[0].click(); };
  it("다시 뽑기는 다음 셋이고, 끝나면 처음으로 돌아온다", async () => {
    at(); const all = options("rapids"), seen: string[] = []; expect(btn("nameLater")).toBeUndefined();
    for (let i = 0; i < Math.ceil(all.length / 3); i++) { seen.push(...picks()); await press("nameAgain"); }
    expect(seen).toEqual(all); expect(picks()).toEqual(all.slice(0, 3));
  });
  it("직접 쓴다. 화면이 새로 와도 쓰던 글과 초점이 남고, 앞뒤 빈칸을 떼고 NFC로 보낸다", async () => {
    at(); await press("nameWrite"); expect(btn("namePut").disabled).toBe(true); const i = type(` ${"늦잠여울".normalize("NFD")} `); expect(document.activeElement).toBe(i);
    show(); show(); expect(i.value).toBe(` ${"늦잠여울".normalize("NFD")} `); expect(document.activeElement).toBe(i);
    await press("namePut"); expect(sent).toEqual([{ type: "name", at: "rapids", name: "늦잠여울" }]); expect(el.textContent).toContain("늦잠여울"); expect(box().textContent).toContain(N.note);
  });
  it("언어 변경 뒤 보고 있던 후보 묶음이 비면 첫째로 돌아가고 보낸 이름의 답을 계속 기다린다", async () => {
    at(); await press("nameAgain"); await press("nameWrite"); const input = type("첫눈여울");
    answers = false; await press("namePut"); expect(btn("namePut").disabled).toBe(true);
    const v = view(), [{ order }] = v.naming;
    Object.assign(env, { copyRevision: env.copyRevision + 1, copy: {
      ...env.copy, locale: "en", placeGroups: [{ id: "rapids", suffix: "X", candidates: [{ index: order[0], name: "Only" }] }],
    } });
    scene.update(v, true);
    expect(q("[data-nameplace] input")[0]).toBe(input); expect(input.value).toBe("첫눈여울");
    expect(btn("namePut").disabled).toBe(true); expect(sent).toHaveLength(1);
    await press("nameChoose"); expect(picks()).toEqual(["Only"]); expect(btn("namePick").disabled).toBe(true);
    g = applyAction(g, sent[0], g.revision, { cat, now: 9, past }); show();
    expect(box().textContent).toContain(N.done("첫눈여울")); expect(sent).toHaveLength(1);
  });
  it("엔터로도 적는다. 한글을 조합하는 중의 엔터는 보내지 않는다", async () => {
    at(); await press("nameWrite"); const i = type("첫눈");
    i.dispatchEvent(Object.assign(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }), {})); const e = new KeyboardEvent("keydown", { key: "Enter" }); Object.defineProperty(e, "isComposing", { value: true });
    expect(sent).toHaveLength(1); sent = []; i.dispatchEvent(e); expect(sent).toEqual([]);
  });
  it("쓸 수 없는 이름과 겹치는 이름은 까닭을 말하고 쓴 글을 지우지 않는다", async () => {
    at({ captain: me([nm("shadow", [3, 3], "고래등")]) }); await press("nameWrite");
    for (const [s, why] of [["아홉글자나되는이름", N.bad], ["고래등", N.taken]] as const) { const i = type(s); await press("namePut"); expect(q("[role=alert]").map((e) => e.textContent)).toContain(why); expect(i.value).toBe(s); }
    expect(sent).toEqual([]); type("고래꼬리"); expect(q("[role=alert]").map((e) => e.textContent)).not.toContain(N.taken); await press("nameChoose"); expect(picks()).toHaveLength(3);
  });
  it("답이 없으면 못 적었다고 말하고 다시 누를 수 있다. 늦게 온 답도 받는다. 끊겼으면 누를 수 없다", async () => {
    vi.useFakeTimers(); answers = false; at(); await press("nameWrite"); const i = type("첫눈여울"); await press("namePut"); expect(btn("namePut").disabled).toBe(true);
    vi.advanceTimersByTime(3000); expect(box().textContent).toContain(N.failed); expect(i.value).toBe("첫눈여울"); expect(btn("namePut").disabled).toBe(false);
    g = applyAction(g, sent[0], g.revision, { cat, now: 9, past }); show(); expect(el.textContent).toContain("첫눈여울"); expect(box().textContent).not.toContain(N.failed);
    at({}, "shadow"); show(false); expect(q('[data-act="namePick"]').every((b) => b.disabled)).toBe(true); show(); ok = false; await press("namePick"); expect(box().textContent).toContain(N.failed);
  });
  it("실패를 알린 뒤 다른 이름을 쓰는 중에 늦은 답이 와도 쓰던 글이 남는다", async () => {
    vi.useFakeTimers(); answers = false; at(); await press("namePick"); vi.advanceTimersByTime(3000); expect(box().textContent).toContain(N.failed); await press("nameWrite"); const i = type("첫눈여울");
    g = applyAction(g, sent[0], g.revision, { cat, now: 9, past }); show(); expect(i.value).toBe("첫눈여울"); expect(q("[data-nameplace] input")).toHaveLength(1); expect(document.activeElement).toBe(i);
    answers = true; await press("namePut"); expect(view().captain.names[0].name).toBe("첫눈여울"); expect(btn("nameFix")).toBeDefined();
  });
  it("쓰는 동안에는 배가 다른 바다로 넘어가도 장이 그대로다", async () => {
    const sail = (sailedMs: number): Game => offSea("w1", { from: "starnet", to: "z1", sailedMs, events: [] }, { found: ["rapids"], captain: me() });
    g = sail(1_100_000); use(chartScene()); q('[data-place="rapids"]')[0].click(); await press("nameWrite"); const i = type("늦잠"); g = sail(1_300_000); show(); expect(document.activeElement).toBe(i); expect(i.closest("[hidden]")).toBeNull();
    await press("nameChoose"); show(); expect(q("[data-offmap]")).toEqual([]);
  });
  it("적은 이름을 고치고, 고치다 그만둘 수 있다. 태그는 글자로만 보인다", async () => {
    at({ captain: me([nm("rapids", [4, 0], "<b>여울</b>")]) }); expect(el.textContent).toContain("<b>여울</b>"); expect(q("b").map((e) => e.textContent)).not.toContain("여울");
    await press("nameFix"); expect(picks()).toHaveLength(3); await press("nameStop"); expect(picks()).toEqual([]); expect(document.activeElement).toBe(btn("nameFix"));
    await press("nameFix"); const name = picks()[0]; await press("namePick"); expect(view().captain.names).toEqual([nm("rapids", [4, 0], name)]); expect(el.textContent).toContain(name);
  });
  it("연결이 끊긴 사이 고치려 해도 초점이 사라지지 않는다", async () => {
    at({ captain: me([nm("rapids", [4, 0], "흰목")]) }); show(false); await press("nameFix");
    expect(picks()).toHaveLength(3); expect(btn("namePick").disabled).toBe(true); expect(el.contains(document.activeElement)).toBe(true); expect((document.activeElement as HTMLButtonElement).disabled).toBe(false);
  });
  it("다른 곳을 고르면 쓰던 것을 버리고 그곳을 묻는다. 남은 이름의 수를 말한다", async () => {
    at(); expect(el.textContent).toContain(N.left(2)); await press("nameWrite"); type("첫눈"); q('[data-place="shadow"]')[0].click(); expect(picks()).toEqual(options("shadow").slice(0, 3));
    at({ found: ["rapids", "sandbar", "shadow", "paperbay"], captain: me([nm("sandbar", [7, 1], "가"), nm("shadow", [3, 3], "나"), nm("paperbay", [0, 4], "다")]) }); expect(el.textContent).toContain(N.full); expect(box()).toBeUndefined();
  });
  it("다른 꿈이면 지을 수 없고, 마지막 섬은 돌아온 뒤에도 고친다", async () => {
    at({ captain: me([nm("rapids", [4, 0], "늦잠여울")], 1, "trade") }); expect(box()).toBeUndefined(); expect(el.textContent).not.toContain(N.left(1));
    at({ captain: me([nm(LAST_ISLE, null, "끝섬")]) }); const end = q("[data-nameplace]").at(-1)!; expect(q("[data-end]").at(-1)!.textContent).toContain("끝섬"); end.querySelector<HTMLButtonElement>('[data-act="nameFix"]')!.click();
    [...end.querySelectorAll<HTMLButtonElement>('[data-act="namePick"]')][0].click(); expect(sent.at(-1)).toMatchObject({ type: "name", at: LAST_ISLE }); expect(g.captain.names[0].name).not.toBe("끝섬");
  });
});

describe("마지막 섬의 네 형편", () => {
  const at = (o: { choice?: number; name?: string } = {}): void => {
    g = offSea("last-chart", { to: "starnet", sailedMs: 2_400_000, last: { dream: "chart" } as never, events: [event({ id: "last-chart", state: o.choice === undefined ? "open" : "done", choice: o.choice ?? null, outcome: o.choice === undefined ? null : 0 })] }, { captain: me(o.name === undefined ? [] : [nm(LAST_ISLE, null, o.name)]) });
    use(lastScene());
  };
  it("고르고, 이름을 짓고, 다 보고, 들어간다. 이름 앞에는 '계속'도 '나중에 짓기'도 없다", async () => {
    at(); expect(view().sea!.last!.scene).toBe("open"); expect(box()).toBeUndefined(); q("[data-choice]")[1].click(); await Promise.resolve();
    expect(view().sea!.last!.scene).toBe("name"); expect(box().textContent).toContain(N.askLast); expect(btn("nameLater")).toBeUndefined(); expect(btn("lastSeen")).toBeUndefined();
    const name = picks()[2]; await press("namePick", 2); expect(view().sea!.last!.scene).toBe("result"); expect(box().textContent).toContain(N.done(name)); expect(el.textContent).toContain(LINES.namedLast);
    await press("nameFix"); await press("namePick"); expect(view().sea!.last!.scene).toBe("result"); await press("lastSeen"); expect(view().sea!.last!.scene).toBe("seen");
  });
  it("들어가기만 눌러도 한 걸음씩 간다: 첫째를 고르고, 첫 후보를 적어 보이고, 다 보고, 들어가 이룬다", async () => {
    at(); await press("enter"); expect(view().sea!.events[0].choice).toBe(0); expect(view().sea!.last!.scene).toBe("name"); const first = picks()[0];
    await press("enter"); expect(view().sea!.last!.scene).toBe("result"); expect(box().textContent).toContain(N.done(first));
    const enter = async (): Promise<void> => { env.act({ type: "enter" }); await Promise.resolve(); };
    await enter(); expect(view().sea!.last!.scene).toBe("seen"); expect(g.captain.done).toBeNull(); await enter(); expect(g.place.at).toBe("port"); expect(g.captain.done).toMatchObject({ choice: 0 });
  });
  it("쓰는 중에 들어가기로 이름이 적혀도, 고치기를 누르면 후보부터 나온다", async () => {
    at({ choice: 0 }); await press("nameWrite"); type("별섬"); await press("enter"); expect(view().sea!.last!.scene).toBe("result"); await press("nameFix"); expect(picks()).toHaveLength(3); expect(document.activeElement).toBe(q('[data-act="namePick"]')[0]);
  });
  it("후보를 넘기고 입력 중 언어를 바꿔도, 입항은 새 전체 목록의 첫 이름만 한 번 보낸다", async () => {
    at({ choice: 1 });
    const previous = picks()[0];
    await press("nameAgain"); expect(picks()).not.toContain(previous);
    const typed = language.ja.self;
    await press("nameWrite"); const input = type(typed); input.setSelectionRange(1, 3);
    const v = view(), entry = v.naming[0];
    const copy = createCopy(readBundle(locales.ja, "ja"));
    const [lastName] = namesFor(v, entry, copy);
    expect(lastName).not.toBe(previous);
    Object.assign(env, { copyRevision: env.copyRevision + 1, copy });
    scene.update(v, true);
    expect(q("[data-nameplace] input")[0]).toBe(input);
    expect(document.activeElement).toBe(input); expect([input.value, input.selectionStart, input.selectionEnd]).toEqual([typed, 1, 3]);
    expect(sent).toEqual([]);
    await press("enter");
    expect(sent).toEqual([{ type: "enter", lastName }]);
    expect(g.captain.names).toEqual([{ id: LAST_ISLE, cell: null, name: lastName }]);
  });
  it("닫았다 열어도 그 형편에서 잇는다", () => {
    at({ choice: 2 }); expect(picks()).toHaveLength(3); at({ choice: 2, name: "끝섬" }); expect(btn("lastSeen")).toBeDefined(); expect(btn("nameFix")).toBeDefined();
  });
});

describe("이름을 부르는 다른 곳", () => {
  it("도감의 지도 밖 장은 지은 이름과 생김새를 말하고, 물음표는 이 바다에서 아직 못 본 수다", () => {
    g = atOff("starnet", { found: ["rapids"], captain: me([nm("rapids", [4, 0], "늦잠여울")]) }); codex = ["rapids", "shadow"]; expect(view().offmap!.fresh).toBe(2);
    use(logScene()); q('button[data-part="found"]')[0].click();
    const tile = q('[data-found="rapids"]')[0]; expect(tile.getAttribute("aria-label")).toBe("늦잠여울"); tile.click();
    for (const s of [T.log.codexOff, "늦잠여울", T.offmap.looks(looks("rapids"))]) expect(el.textContent).toContain(s); expect(q('[data-found="shadow"]')[0].getAttribute("aria-label")).toBe(looks("shadow"));
    expect(el.innerHTML).not.toMatch(/sandbar|paperbay/);
  });
  it("일지에 4등급 배, 찾기, 지은 이름이 있다. 고친 이름은 옛 줄에도 고쳐진다", () => {
    const names = [nm("rapids", [4, 0], "늦잠여울"), nm(LAST_ISLE, null, "끝섬")];
    g = atOff("starnet", { found: ["rapids"], captain: me(names), log: [{ k: "grade", grade: 4, n: 1, at: 1 }, { k: "voyage", from: "starnet", to: "starnet", events: [], n: 2, at: 2 }, { k: "found", id: "rapids", n: 2, at: 3 }, { k: "name", id: "rapids", n: 2, at: 4 }, { k: "name", id: LAST_ISLE, n: 3, at: 5 }] });
    use(logScene()); const rows = q("[data-entry]").map((e) => e.textContent!);
    [T.log.named("끝섬"), T.log.named("늦잠여울"), T.log.found("늦잠여울"), T.log.exploreOff, T.log.grade4].forEach((s, i) => expect(rows[i]).toContain(typeof s === "string" ? s : (s as (x: string) => string)(cat.ports.find((p) => p.id === "starnet")!.name))); expect(rows[0]).toContain(T.log.lastIsle);
  });
  it("지난 선장들의 이야기는 저마다 지은 이름으로 부른다", () => {
    const a = { ...pastOf(1, "물마루", [nm("rapids", [4, 0], "늦잠여울"), nm(LAST_ISLE, null, "첫끝섬")]), found: ["rapids"] }, b = { ...pastOf(2, "해질녘", [nm("rapids", [4, 0], "도시락여울"), nm(LAST_ISLE, null, "둘째끝섬")]), found: ["rapids"] }, c = { ...pastOf(3, "모래알", []), found: ["rapids"] };
    const said = (p: Past, all = [a, b, c]): string => Array.from({ length: 60 }, (_, tone) => storyOf({ ...p, tone }, env.copy, all).join(" ")).join(" ");
    expect(said(a)).toContain("늦잠여울"); expect(said(a)).not.toMatch(/도시락여울|둘째끝섬/); expect(said(b)).toContain("도시락여울"); expect(said(b)).not.toMatch(/늦잠여울|첫끝섬/); expect(said(c)).toContain("도시락여울"); expect(said(c)).not.toContain(looks("rapids"));
  });
});
