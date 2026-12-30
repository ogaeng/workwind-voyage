import type { View } from "../../../shared/schema";
import type { Env } from "../../app";
import { actButton, goodPic, make, portName, sayBox } from "../bits";
import { crewCorner } from "./crew";
import { clueCorner, taleCorner, type Heard } from "./tales";
import type { PortView, Tab } from "./tab";

export function pubTab(env: Env, stories: Heard): Tab {
  // ── 주점: 크게 선 그 항구 사람, 할 말이 있는 선원, 소문 듣기, 숨은 섬 이야기, 배 타려는 사람과 우리 선원, 들은 소문 쪽지 ──
  const el = make("div");
  const person = sayBox(env);
  person.el.classList.add("host");
  // 소문을 들으면 새 쪽지는 맨 아래에 붙는다. 작은 화면에서도 들은 것이 보이게 그 쪽지까지 내린다.
  let asked = false, had = new Set<string>();
  const hearBtn = actButton("hear", () => { asked = env.act({ type: "hear" }); });
  hearBtn.className = "act";
  const idle = make("span", "dim");
  const heard = make("h3");
  const host = make("div");
  const crew = crewCorner(env), tale = taleCorner(env), clue = clueCorner(env, stories);
  el.append(person.el, tale.el, hearBtn, idle, clue.el, crew.el, heard, host);
  let sig = "", revision = -1;
  let pics: { update(have: number): void }[] = [];

  function update(v: View, port: PortView, online: boolean): void {
    const copy = env.copy, { T, LINES, GOOD_TEXT, cat } = copy, P = T.port;
    const relabel = revision !== env.copyRevision;
    if (relabel) {
      revision = env.copyRevision;
      hearBtn.textContent = P.hear;
      idle.textContent = LINES.idlePub;
      heard.textContent = P.heard;
    }
    const text = cat.ports.find((p) => p.id === port.id);
    person.set(text === undefined ? null : `face-${port.id}`, text?.person.name ?? "", text?.person.hello ?? "");
    for (const c of [tale, clue, crew]) c.update(v, port, online);
    hearBtn.hidden = !port.canHear;
    hearBtn.disabled = !online;
    idle.hidden = port.canHear || v.rumors.length > 0; // 들은 소문이 아래에 있으면 없다고 하지 않는다
    heard.hidden = v.rumors.length === 0;
    // 쪽지는 바뀔 때만 다시 만든다.
    const keys = v.rumors.map((r) => `${r.from}|${r.port}|${r.good}|${r.dir}|${r.teller}`);
    const next = JSON.stringify([v.rumors, v.rumors.map((r) => portName(v, copy, r.port))]);
    if (next !== sig || relabel) {
      sig = next;
      pics = [];
      host.replaceChildren(...v.rumors.map((r) => {
        const note = make("div", "item note"), pic = goodPic(env, r.good), mid = make("div", "mid");
        pics.push(pic);
        const teller = cat.tellers.find((t) => t.id === r.teller);
        mid.append(
          make("span", "", P.rumor(portName(v, copy, r.port), GOOD_TEXT[r.good].name, r.dir === "up")),
          make("span", "dim", teller === undefined ? "" : `${teller.name} · ${teller.line}`),
          make("span", "dim", P.rumorLeft(r.left)),
        );
        note.append(pic.el, mid);
        return note;
      }));
    }
    for (const p of pics) p.update(0); // 그림은 나중에 올 수 있다
    const added = keys.findIndex((k) => !had.has(k));
    if (asked && added >= 0) { asked = false; host.children[added]?.scrollIntoView?.({ block: "nearest" }); }
    if (!port.canHear) asked = false; // 더 들을 것이 없으면 나중에 바다에서 들은 소문으로 내리지 않는다
    had = new Set(keys);
  }

  return { el, update };
}
