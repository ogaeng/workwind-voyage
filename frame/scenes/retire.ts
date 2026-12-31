import { RULES } from "../../shared/game/rules";
import { storyOf } from "../../shared/game/story";
import type { CrewId, Past, View } from "../../shared/schema";
import type { Env, Scene } from "../app";
import { actButton, focusOn, make, syncRows, syncTitle, titleRow } from "./bits";
import { captainName } from "./captain";
import { nameBox } from "./name";
import { faceOf, nameLine } from "./port/crew";

type Page = 0 | 1 | 2 | 3;
type Warning = "stale" | "heirLeft" | "save";

/** 은퇴 네 장: 이야기, 함께 갈 사람, 다음 선장, 새 바다로. 마지막 단추를 누르기 전에는 아무것도 바뀌지 않는다. */
export function retireScene(): (env: Env) => Scene {
  return (env: Env): Scene => {
    const el = make("section", "scene"), panel = make("div", "panel"), body = make("div", "body");
    el.dataset.scene = "retire";
    panel.append(body);
    el.append(panel);
    let page: Page = 0, last: View | null = null, online = false;
    /** 함께 갈 사람. undefined면 아직 고르지 않았다. */
    let heir: CrewId | null | undefined;
    /** 넷째 장을 연 때의 선장과 번호. 그때 본 것과 지금이 같을 때만 은퇴한다. */
    let at: { n: number; revision: number; epoch?: string } | null = null;
    /** 보내고 답을 기다린다. */
    let waiting = false, warning: Warning | null = null, copyRevision = -1;

    const top = titleRow(env, env.copy.T.captain.retire), quit = top.querySelector<HTMLButtonElement>('[data-act="back"]')!;
    const head = make("h3"), warn = make("p", "lead");
    warn.setAttribute("role", "alert");
    const pages = [make("div", "tale"), make("div"), make("div"), make("div")] as const;
    const nav = make("div", "steps-nav"), prev = actButton("prev", () => turn((page - 1) as Page)), next = actButton("next", () => turn((page + 1) as Page));
    prev.className = "act quiet";
    next.className = "act";
    const go = actButton("retire", () => {
      const name = naming.value();
      if (at === null || heir === undefined || name === null) return;
      if (!env.act({ type: "retire", captain: at.n, heir, name }, at.revision)) return;
      env.confirmGuard?.(null);
      waiting = true;
      warning = null;
      draw();
      focusOn(head); // 막힌 단추에 두면 브라우저가 초점을 버려, 새 바다의 화면으로 이어 주지 못한다
    });
    go.className = "act";
    nav.append(prev, next, go);
    body.append(top, head, warn, ...pages, nav);

    function turn(to: Page): void {
      page = to;
      warning = null;
      at = to === 3 && last !== null ? { n: last.captain.n, revision: last.revision, epoch: env.epoch } : null;
      draw();
      body.scrollTop = 0;
      focusOn(head);
      env.confirmGuard?.(to === 3 ? go : null);
    }

    // ── 1 이야기 ──
    const pic = make("img", "scene-pic"), who = make("p", "who"), told = make("div");
    pic.alt = "";
    pages[0].append(pic, who, told);
    let toldSig = "";
    /** 맺는말은 누구와 가는지에 달려서 마지막 장에 적는다. */
    const story = (me: Past): string[] => storyOf({ ...me, heir: heir ?? null }, env.copy, last?.captain.past);

    // ── 2 함께 갈 사람 ──
    const mates = make("div"), alone = actButton("alone", () => { heir = null; warning = null; draw(); });
    alone.className = "act quiet";
    const aloneTitle = make("span"), aloneNote = make("small"), none = make("p", "dim"), heirNote = make("p", "dim");
    alone.append(aloneTitle, aloneNote);
    pages[1].append(heirNote, none, mates, alone);
    type MateRow = { btn: HTMLButtonElement; face: { update(): void }; tales: HTMLElement; updateName(): void };
    const rows = new Map<CrewId, MateRow>();
    function mateRow(id: CrewId): MateRow {
      const btn = make("button", "item heir"), face = faceOf(env, id), mid = make("span", "mid"), tales = make("span", "dim");
      btn.dataset.heir = id;
      mid.append(nameLine(id, env.copy), tales);
      btn.append(face.el, mid);
      btn.addEventListener("click", () => { heir = id; warning = null; draw(); });
      let language = env.copyRevision;
      return { btn, face, tales, updateName() {
        if (language !== env.copyRevision) {
          language = env.copyRevision;
          mid.firstElementChild!.replaceWith(nameLine(id, env.copy));
        }
      } };
    }

    // ── 3 다음 선장 ──
    const naming = nameBox(env, () => draw()), nameNote = make("p", "dim");
    pages[2].append(nameNote, naming.el);

    // ── 4 새 바다로 ──
    const closing = make("p", "lead"), nextName = make("b"), nextNth = make("span", "tag"), nextWho = make("p", "who"), keep = make("ul"), leave = make("ul"), lists = make("div", "bags");
    const keepTitle = make("b"), leaveTitle = make("b"), noBack = make("p", "dim warn");
    const bag = (title: HTMLElement, list: HTMLElement): HTMLElement => { const b = make("div", "item"); b.append(title, list); return b; };
    lists.append(bag(keepTitle, keep), bag(leaveTitle, leave));
    nextWho.append(nextName, nextNth);
    pages[3].append(closing, nextWho, lists, noBack);

    function draw(): void {
      const v = last, me = v?.captain.me ?? null;
      if (v === null || me === null) return;
      const copy = env.copy, { T, CREW_TEXT, DREAM_TEXT } = copy, R = T.retire;
      if (copyRevision !== env.copyRevision) {
        copyRevision = env.copyRevision;
        syncTitle(top, env, T.captain.retire);
        prev.textContent = R.prev; next.textContent = R.next;
        aloneTitle.textContent = R.alone; aloneNote.textContent = R.aloneNote; none.textContent = R.noCrew; heirNote.textContent = R.heirNote;
        nameNote.textContent = R.nameNote; noBack.textContent = R.noBack; keepTitle.textContent = R.keep; leaveTitle.textContent = R.leave;
      }
      const aboard = v.crew.filter((m) => m.aboard), docked = v.port !== null;
      head.textContent = R.page(page + 1, R.steps[page]);
      pages.forEach((p, i) => { p.hidden = i !== page; });
      const message = !docked ? T.captain.atPort : warning === "save" ? T.problem.retire : warning === null ? "" : R[warning];
      warn.hidden = message === "";
      if (warn.textContent !== message) warn.textContent = message;

      const art = env.art(`last-${me.dream}`);
      pic.hidden = art === null;
      if (art !== null && pic.src !== art.src) pic.src = art.src;
      const lines = story(me), sig = JSON.stringify([copyRevision, lines, me.name]);
      if (sig !== toldSig) {
        toldSig = sig;
        who.replaceChildren(make("b", "", captainName(me, copy)), make("span", "tag", DREAM_TEXT[me.dream].name));
        told.replaceChildren(...lines.slice(0, -1).map((s) => make("p", "", s)));
        closing.textContent = lines[lines.length - 1];
      }

      none.hidden = aboard.length > 0;
      if (aboard.length === 0 && heir === undefined) heir = null;
      syncRows(mates, aboard.map((m) => {
        let row = rows.get(m.id);
        if (row === undefined) rows.set(m.id, (row = mateRow(m.id)));
        row.face.update();
        row.updateName();
        row.tales.textContent = R.tales(m.tale, RULES.tale.at.length);
        row.btn.setAttribute("aria-pressed", String(heir === m.id));
        return row.btn;
      }));
      alone.setAttribute("aria-pressed", String(heir === null));

      const name = naming.value();
      nextName.textContent = name ?? "";
      nextNth.textContent = T.captain.nth(v.captain.n + 1);
      keep.replaceChildren(...[
        R.bosun, ...(heir == null ? [] : [CREW_TEXT[heir].name]), R.codex(v.codex.length), ...(me.names.length === 0 ? [] : [R.names(T.list(me.names.map((x) => x.name)))]), R.allTales, R.stories,
      ].map((s) => make("li", "", s)));
      leave.replaceChildren(...[R.ship, R.money(v.money), R.goods, R.ties].map((s) => make("li", "", s)));

      prev.hidden = page === 0;
      next.hidden = page === 3;
      go.hidden = page !== 3;
      next.disabled = (page === 1 && heir === undefined) || (page === 2 && name === null);
      go.disabled = !online || !docked || waiting || name === null || heir === undefined;
      go.textContent = waiting ? R.going : R.go;
      quit.textContent = waiting ? R.close : R.quit; // 보낸 뒤에는 닫아도 은퇴가 취소되지 않는다
      prev.disabled = waiting; // 나가는 단추는 늘 열어 둔다. 답을 잃어도 갇히지 않고, 저장은 서버가 끝낸다
    }

    return {
      el,
      update(v, on) {
        last = v;
        online = on;
        naming.update(v, true); // 이름은 끊겨 있어도 고를 수 있다
        if (!on) waiting = false; // 끊긴 동안의 답은 오지 않는다
        const gone = heir != null && !v.crew.some((m) => m.id === heir && m.aboard);
        if (at !== null && at.epoch !== env.epoch) {
          waiting = false;
          turn(2);
          warning = "stale";
        }
        if (page === 3 && at !== null) {
          if (waiting && v.problem?.kind === "retire") { waiting = false; warning = "save"; }
          if (at.revision !== v.revision || at.n !== v.captain.n) { // 다른 창에서 무언가 바뀌었다. 넷째 장을 새로 보인다
            at = { n: v.captain.n, revision: v.revision, epoch: env.epoch };
            waiting = false;
            warning ??= "stale";
          }
        }
        if (gone) {
          heir = undefined;
          if (page > 1) turn(1);
          if (page === 1) warning = "heirLeft";
        }
        draw();
      },
      destroy: () => env.confirmGuard?.(null),
    };
  };
}
