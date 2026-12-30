import { isSaver } from "../draw/screen";

/** 글과 단추 쪽의 작은 움직임. 글은 늘 바로 바뀌어 있고, 움직임은 그 위에 얹기만 한다. */

const MOVES = ["talk", "hopIn", "hopOut"] as const; // style.css의 이름
const PLAY_MS = 1300; // 가장 긴 움직임(talk 1.12초)보다 길다
const playing = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
/**
 * 한 번짜리 움직임을 처음부터 다시 건다. 앞의 것은 이름이 달라도 떼고, 끝나면 이름을 치운다.
 * 이름이 남으면 가렸다 다시 보일 때 저절로 또 움직인다. 가려진 동안에는 animationend가 오지 않아 시간으로 치운다.
 */
export function play(el: HTMLElement, name: (typeof MOVES)[number]): void {
  clearTimeout(playing.get(el));
  el.classList.remove(...MOVES);
  void el.offsetWidth; // 다시 읽어야 같은 움직임이 처음부터 시작한다
  el.classList.add(name);
  playing.set(el, setTimeout(() => el.classList.remove(name), PLAY_MS));
}

const ROLL_MS = 600;
type NumberRoll = ((n: number) => void) & { refresh(): void };
/** 숫자가 앞의 값에서 차르륵 바뀐다. show는 값을 글로 적는 일이다. */
export function rollNumber(show: (n: number) => void): NumberRoll {
  let now: number | null = null, goal = 0, raf = 0;
  let end: ReturnType<typeof setTimeout> | undefined;
  return Object.assign((n: number) => {
    if (now !== null && n === goal) return; // 구르는 중에 같은 값이 또 와도 그대로 둔다
    const from = now ?? n;
    goal = n;
    now = n;
    cancelAnimationFrame(raf);
    clearTimeout(end);
    show(n);
    if (from === n || isSaver()) return;
    const start = performance.now();
    const step = (): void => {
      const p = Math.min(1, (performance.now() - start) / ROLL_MS);
      now = Math.round(from + (n - from) * (1 - (1 - p) ** 3));
      show(now);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    // rAF가 멈추는 환경에서도 마지막 값은 반드시 맞는다.
    end = setTimeout(() => { cancelAnimationFrame(raf); now = n; show(n); }, ROLL_MS + 100);
    raf = requestAnimationFrame(step); // 다음 그리기 전에 불려 새 값이 먼저 번쩍이지 않는다
  }, { refresh() { if (now !== null) show(now); } });
}

/** 물결이 걷히듯 새 화면이 드러난다. 누르는 것은 막지 않는다. */
export function wipe(host: HTMLElement): void {
  for (const old of [...host.children]) if (old.className === "wipe") old.remove();
  const el = document.createElement("div");
  el.className = "wipe";
  el.setAttribute("aria-hidden", "true");
  el.addEventListener("animationend", () => el.remove());
  setTimeout(() => el.remove(), 1500); // 가려진 탭에서는 끝났다는 소식이 안 올 수 있다
  host.append(el);
}
