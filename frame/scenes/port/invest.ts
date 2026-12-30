import { RULES } from "../../../shared/game/rules";
import type { View } from "../../../shared/schema";
import type { Env } from "../../app";
import { actButton, make } from "../bits";
import type { PortView } from "./tab";


/** 부두의 투자 칸: 지금 단계, 다음 단계에서 늘어나는 것, 투자하기. 가장 큰 배부터 있다. */
export function investCorner(env: Env): { el: HTMLElement; update(v: View, port: PortView, online: boolean): void } {
  const el = make("div", "item invest"), head = make("p", "who"), step = make("span", "tag"), bar = make("span", "bar"), line = make("p", "said"), next = make("p", "gain"), note = make("span", "dim");
  const btn = actButton("invest", () => env.act({ type: "invest" })), cost = make("small"), pips = RULES.invest.price.map(() => make("i"));
  el.dataset.invest = "";
  bar.setAttribute("aria-hidden", "true");
  bar.append(...pips);
  const title = make("b"), label = make("span");
  head.append(title, step, bar);
  btn.className = "act";
  btn.append(label, cost);
  el.append(head, line, next, btn, note);
  return { el, update(v, port, online) {
    const at = port.invest;
    el.hidden = at === null;
    if (at === null) return;
    const { T, LINES } = env.copy, P = T.port, I = P.invest;
    title.textContent = I.title;
    label.textContent = I.go;
    const region = v.ports.find((p) => p.id === port.id)?.region ?? "near", poor = at.price !== null && v.money < at.price;
    step.textContent = I.step(at.step);
    pips.forEach((p, i) => p.classList.toggle("on", i < at.step));
    line.textContent = at.price !== null && !at.warm ? (port.owner?.standing === "hostile" ? LINES.investHostile : LINES.investCold) : at.step === 0 ? LINES.investOpen : LINES.invest[at.step - 1];
    next.hidden = at.price === null || !at.warm;
    next.textContent = I.next[at.step] ?? I.nextShare(RULES.invest.share[region]);
    btn.hidden = at.price === null || !at.warm;
    btn.disabled = !online || poor;
    cost.textContent = at.price === null ? "" : P.won(at.price);
    note.textContent = P.poor;
    note.hidden = btn.hidden || !poor;
  } };
}
