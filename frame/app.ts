import { seaOf } from "../shared/game/hints";
import { live, noticeLine } from "../shared/game/view";
import type { FromFrame, ToFrame } from "../shared/frame-protocol";
import { alertsOf } from "../shared/game/jobstate";
import type { Action, PortId, Region, View } from "../shared/schema";
import type { Copy } from "./copy";
import { loadArt } from "./draw/art";
import { backdrop } from "./draw/backdrop";
import { icon } from "./draw/icons";
import { type Light, lightNow } from "./draw/light";
import { fitWindow, repaint, setSaver, watchResolution } from "./draw/screen";
import { languageControl } from "./language";
import { keepFocus, markOf } from "./scenes/bits";
import { inLast } from "./scenes/last";
import { wipe } from "./scenes/motion";

export type Scene = {
  el: HTMLElement;
  update(v: View, online: boolean): void;
  /** 같은 장면의 언어가 바뀌면 update 직전에 한 번 호출한다. */
  refresh?(v: View, online: boolean): void;
  /** 서버 상태는 그대로이고 항해 시각만 흘렀다. */
  progress?(v: View): void;
  /** 절전 중 서버 소식만 올 때 비교할 그림 재료. 창 크기와 그림 파일은 따로 감시한다. */
  picture?(): object | null;
  destroy(): void;
  /** 바다에서 항구로 막 들어왔을 때 한 번. 처음 켜거나 해도를 보고 온 것은 아니다. */
  arrived?(): void;
  /** 넓은 창에서 옆 칸을 열거나 바꾸거나 닫아 눈길이 떠날 때. 그만두기처럼 묻던 것을 푼다. */
  leave?(): void;
};
export type Panel = "chart" | "log" | "hold" | "dream" | "retire";
/** 연 화면에서 먼저 펼칠 것: 해도의 해역(isles는 먼 바다의 섬 찾기, blank는 지도 밖의 빈칸 채우기), 일지의 선장 칸. */
export type Page = Region | "isles" | "blank" | "captain";
/** 일지의 의뢰에서 해도로 갈 때: 고를 항구와, 돌아와 펼 의뢰. */
export type Spot = { port: PortId; job: string };
export type Env = {
  /** Paseo 서버 실행이 바뀌면 같은 revision이라도 다시 확인한다. */
  readonly epoch?: string;
  readonly copy: Copy;
  readonly copyRevision: number;
  /** 막혀 있으면 아무 일도 안 하고 false. at: 앞서 본 화면의 번호로 보낸다. 그사이 달라졌으면 서버가 받지 않는다. */
  act(a: Action, at?: number): boolean;
  /** 화면 전환으로 이어 누르기가 막힐 수 있는 확정 단추. null이면 표시를 지운다. */
  confirmGuard?(button: HTMLButtonElement | null): void;
  /** 아직 없으면 null. */
  art(name: string): HTMLImageElement | null;
  /** null이면 닫는다. at: 먼저 펼칠 것이나, 보러 온 의뢰. */
  open(panel: Panel | null, at?: Page | Spot): void;
  /** 닫기 단추. 의뢰를 보러 온 해도면 일지의 그 의뢰로, 선장 칸에서 연 꿈과 은퇴면 선장 칸으로 돌아가고, 아니면 닫는다. */
  back?(): void;
  /** 의뢰를 보러 온 해도나, 거기서 돌아온 일지면 그 의뢰. */
  spot?(): Spot | null;
  /** 열 때 먼저 펼쳐 달라고 한 것. */
  region?(): Page | null;
};
export type Scenes = Record<"port" | "sea" | "fight" | "fog" | "far" | "off" | "ask" | "last" | Panel, (env: Env) => Scene>;
type Layer<Name extends keyof Scenes> = { name: Name; scene: Scene; now: View };

const isPanel = (name: keyof Scenes): boolean => name === "chart" || name === "log" || name === "hold" || name === "dream" || name === "retire";
/** 달라졌을 때만 쓴다. 같은 글을 다시 써도 화면을 읽는 기기는 또 읽는다. */
const say = (el: HTMLElement, text: string): void => { if (el.textContent !== text) el.textContent = text; };
const TICK_MS = 500; // 남은 시간을 고쳐 부르는 간격
const TWICE_MS = 500, TWICE_PX = 24; // 이 안에 같은 자리를 다시 누르면 두 번 누른 것
const ACT_LOCK_MS = 3000; // 답이 올 때까지 행동을 막는 시간
const TOAST_MS = 2200; // 절전을 켜고 끈 것을 알리는 시간
const DREAM_MS = 6000; // 꿈을 정한 뒤의 말은 두 문장이라 더 오래 둔다

export function mountApp(root: HTMLElement, send: (m: FromFrame) => void, scenes: Scenes,
  policy?: { localNotices?: boolean; partial?: boolean; prefsFailed?: boolean; unavailable?: boolean; initialCopy?: Copy }) {
  let copy = policy?.initialCopy ?? null, copyRevision = 0;
  let view: View | null = null;
  let destroyed = false;
  /** 표시한 상태의 실행 번호. Orca에서는 없다. */
  let epoch: string | undefined;
  const localNotices = policy?.localNotices === true;
  let online = true;
  /** 누를 수 있나: 이어져 있고, 저장을 지키느라 잠긴 항해가 아니다. */
  const usable = (): boolean => online && view?.readOnly !== true;
  let panel: Panel | null = null;
  /** 해도에서 먼저 펼칠 해역. */
  let wanted: Page | null = null;
  /** 꿈과 은퇴를 선장 칸에서 열었다. 닫으면 거기로 돌아간다. */
  let fromLog = false;
  /** 해도로 보러 간 의뢰. 일지로 돌아와 닫을 때까지 기억한다. */
  let spot: Spot | null = null;
  const pictures = new Map<string, HTMLImageElement>();
  let shown: Layer<keyof Scenes> | null = null;
  /** 넓은 창에서는 해도와 일지와 내 배가 그림을 가리지 않고 오른쪽 칸에 뜬다. */
  let beside: Layer<Panel> | null = null;
  let wide = false;
  let sky: { light: Light; region: Region } = { light: "dusk", region: "near" }; // 양옆에 깔린 바다의 하늘
  let receivedAt = 0;
  let tick: ReturnType<typeof setTimeout> | undefined;
  let locked = false;
  let lockTimer: ReturnType<typeof setTimeout> | null = null;
  let saving = false;
  let landing = false; // 바다를 떠났고 아직 항구 화면을 보지 않았다
  let noticeAgent: string | null = null;

  // ── 뼈대 ──
  const problem = document.createElement("p");
  problem.className = "problem";
  problem.dataset.problem = "";
  problem.setAttribute("role", "alert");
  problem.hidden = true;

  const stage = document.createElement("div");
  stage.className = "stage";

  const tools = document.createElement("div");
  tools.className = "picture-tools";
  const actions = document.createElement("div");
  actions.className = "picture-actions";
  const nav = document.createElement("nav");
  nav.className = "open";
  const panelBtns = new Map<"chart" | "log" | "hold", { btn: HTMLButtonElement; label: HTMLElement }>();
  function toolLabel(btn: HTMLButtonElement, short = false): HTMLElement {
    const label = document.createElement("span");
    label.className = short ? "tool-short" : "tool-label";
    if (short) label.setAttribute("aria-hidden", "true");
    btn.append(label);
    return label;
  }
  for (const [name, pic] of [["chart", "chart"], ["log", "log"], ["hold", "sail"]] as const) {
    const btn = document.createElement("button");
    btn.dataset.open = name;
    btn.append(icon(pic));
    const label = toolLabel(btn);
    btn.addEventListener("click", () => open(panel === name ? null : name));
    panelBtns.set(name, { btn, label });
    nav.append(btn);
  }
  const holdBtn = panelBtns.get("hold")!.btn, holdShort = toolLabel(holdBtn, true);
  // ── 절전 모드: 그림 왼쪽 위의 단추로 바로 켜고 끈다. 끊겨 있어도 된다 ──
  const controls = document.createElement("div");
  controls.className = "open controls";
  const power = document.createElement("div");
  power.className = "power";
  const saverBtn = document.createElement("button");
  saverBtn.dataset.act = "saver";
  saverBtn.append(icon("battery"));
  const saverLabel = toolLabel(saverBtn), saverShort = toolLabel(saverBtn, true);
  const toast = document.createElement("p");
  toast.className = "toast";
  toast.setAttribute("role", "status");
  let toastTimer: ReturnType<typeof setTimeout> | undefined;
  type Toast = { saver: boolean } | { shard: number } | "dream";
  let currentToast: Toast | null = null;
  saverBtn.addEventListener("click", () => {
    if (destroyed) return;
    const on = !saving;
    showSaver(on); // 저장을 기다리지 않고 바로 바꾼다
    send({ type: "prefs", saver: on });
    tell({ saver: on }, TOAST_MS);
  });
  function paintToast(): void {
    const t = currentToast, words = copy;
    const text = t === null || words === null ? "" : t === "dream" ? words.LINES.dreamSet
      : "shard" in t ? words.LINES.shard[t.shard] : t.saver ? words.T.buttons.saverOn : words.T.buttons.saverOff;
    say(toast, text);
  }
  function clearToast(): void {
    currentToast = null;
    paintToast();
  }
  function tell(message: Toast, ms: number): void {
    currentToast = message;
    paintToast();
    clearTimeout(toastTimer);
    toastTimer = setTimeout(clearToast, ms);
  }
  power.append(saverBtn);
  actions.append(controls, nav);
  tools.append(actions, toast);
  stage.append(tools);

  const noticeBar = document.createElement("footer");
  noticeBar.className = "notice";
  noticeBar.hidden = true;
  noticeBar.setAttribute("role", "status");
  const noticeText = document.createElement("span");
  const gotoBtn = document.createElement("button");
  gotoBtn.dataset.act = "goto";
  gotoBtn.addEventListener("click", () => {
    if (!destroyed && noticeAgent !== null) send({ type: "goto", agentId: noticeAgent });
  });
  noticeBar.append(noticeText, gotoBtn);

  stage.hidden = true;
  root.append(problem, stage, noticeBar);
  const language = languageControl(root, send, [problem, stage, noticeBar], () => copy, applyCopy, focusScene,
    () => policy?.unavailable === true);
  controls.append(language.trigger, power);

  // 누르면 줄이 사라지고 아래 단추가 그 자리로 올라오기도 한다. 두 번 눌러도 다른 단추가 눌리지 않게 막는다.
  let tapped: { btn: Element; x: number; y: number; at: number } | null = null;
  let guarded: HTMLButtonElement | null = null;
  let guardTimer: ReturnType<typeof setTimeout> | undefined;
  function clearGuard(): void {
    if (guarded === null) return;
    guarded.removeAttribute("data-click-guard");
    guarded = null;
    root.removeEventListener("scroll", placeGuard, true);
    clearTimeout(guardTimer);
  }
  function expireGuard(remaining: number): void {
    clearTimeout(guardTimer);
    guardTimer = setTimeout(clearGuard, remaining);
  }
  function placeGuard(): void {
    if (guarded === null || tapped === null) return;
    if (Date.now() - tapped.at >= TWICE_MS) { clearGuard(); return; }
    const r = guarded.getBoundingClientRect();
    guarded.toggleAttribute("data-click-guard", Math.hypot(r.x + r.width / 2 - tapped.x, r.y + r.height / 2 - tapped.y) < TWICE_PX);
  }
  function guardTap(e: MouseEvent): void {
    if (language.contains(e.target)) return;
    if (e.detail === 0) { clearGuard(); return; }
    const btn = e.target instanceof Element ? e.target.closest("button") : null, at = Date.now();
    if (tapped !== null && btn !== null && btn !== tapped.btn && at - tapped.at < TWICE_MS && Math.hypot(e.clientX - tapped.x, e.clientY - tapped.y) < TWICE_PX) {
      e.stopPropagation();
      e.preventDefault();
      tapped.at = at;
      if (guarded !== null) {
        if (guarded === btn) guarded.setAttribute("data-click-guard", "");
        expireGuard(TWICE_MS);
      }
      return;
    }
    clearGuard();
    tapped = btn === null ? null : { btn, x: e.clientX, y: e.clientY, at };
  }
  root.addEventListener("click", guardTap, true);

  // 글쇠로 하는 사람에게 Esc는 열린 화면의 닫기다. 이름을 적는 칸에서는 적던 글을 지키려고 쓰지 않는다.
  // 글이나 빈 곳을 눌러 초점이 body로 빠져도 듣게 문서에 단다. 이 앱이 내려졌으면 듣지 않는다.
  function keydown(e: KeyboardEvent): void {
    if (!root.isConnected || language.blocked() || e.key !== "Escape" || e.isComposing || panel === null || (e.target instanceof Element && e.target.closest("input, textarea") !== null)) return;
    e.preventDefault();
    env.back?.();
  }
  root.ownerDocument.addEventListener("keydown", keydown);

  // ── 그림 ──
  const env: Env = {
    get epoch() { return epoch; },
    get copy() { return copy!; }, // 화면은 본문이 준비된 뒤에만 만든다.
    get copyRevision() { return copyRevision; },
    act(a, at) {
      if (destroyed || language.blocked() || !usable() || locked || view === null) return false;
      locked = true;
      if (!localNotices) lockTimer = setTimeout(() => {
        locked = false;
        lockTimer = null;
      }, ACT_LOCK_MS);
      send(epoch === undefined
        ? { type: "action", action: a, revision: at ?? view.revision }
        : { type: "action", action: a, revision: at ?? view.revision, epoch });
      return true;
    },
    confirmGuard(button) {
      clearGuard();
      if (button === null || tapped === null) return;
      const left = tapped.at + TWICE_MS - Date.now();
      if (left <= 0) return;
      guarded = button;
      root.addEventListener("scroll", placeGuard, true);
      expireGuard(left);
      placeGuard();
    },
    art: (name) => pictures.get(name) ?? null,
    open,
    region: () => wanted,
    back() {
      if (panel === "chart" && spot !== null) open("log", spot);
      else if ((panel === "dream" || panel === "retire") && fromLog) open("log", "captain");
      else open(null);
    },
    spot: () => spot,
  };
  const behind = backdrop(env.art);
  behind.el.addEventListener("contextrestored", () => behind.draw(sky.light, sky.region));
  root.before(behind.el);

  function open(next: Panel | null, at?: Page | Spot): void {
    const was = panel;
    fromLog = was === "log";
    if (next !== was) shown?.scene.leave?.();
    spot = typeof at === "object" ? at : null;
    wanted = typeof at === "object" ? null : at ?? null;
    panel = next;
    render();
    repaint();
    // 누른 단추가 숨으므로 초점을 이어 준다.
    const job = next === "log" && spot !== null ? [...stage.querySelectorAll<HTMLElement>('[data-scene="log"] [data-job]')].find((e) => e.dataset.job === spot?.job)?.querySelector("button") : null;
    if (next !== null) (job ?? stage.querySelector<HTMLElement>('[data-act="back"]'))?.focus({ preventScroll: true });
    else if (was !== null) {
      if (was === "chart" || was === "log" || was === "hold") panelBtns.get(was)?.btn.focus({ preventScroll: true });
      else focusScene(); // 꿈과 은퇴는 위쪽 단추로 연 것이 아니다
    }
  }

  function focusScene(): void {
    const scene = beside?.scene ?? shown?.scene;
    if (scene === undefined) return;
    scene.el.tabIndex = -1;
    scene.el.focus({ preventScroll: true });
  }

  /** 창에 맞춘 너비와, 넓은 창이면 두 칸의 너비. */
  function resize(): void {
    const fit = fitWindow();
    wide = fit.wide !== null;
    root.dataset.wide = String(wide);
    root.style.setProperty("--w", `${fit.app}px`);
    root.style.setProperty("--pic", `${fit.wide?.pic ?? fit.app}px`);
    root.style.setProperty("--side", `${fit.wide?.side ?? 0}px`);
    render(); // 열어 둔 해도가 옆 칸으로 가거나 돌아온다
    behind.draw(sky.light, sky.region);
    repaint();
  }

  /** 넓은 창에서 연 해도와 일지와 내 배. 뒤의 화면은 그대로 두고 오른쪽 칸만 덮는다. */
  function renderBeside(now: View): void {
    const name = wide ? panel : null;
    if (beside !== null && beside.name !== name) {
      beside.scene.destroy();
      beside.scene.el.remove();
      beside = null;
    }
    root.dataset.beside = String(name !== null);
    if (name === null) return;
    if (beside === null) {
      beside = { name, scene: scenes[name](env), now };
      beside.scene.el.classList.add("beside");
      stage.append(beside.scene.el);
    }
    const { scene } = beside;
    beside.now = now;
    keepFocus(scene.el, () => scene.update(now, usable()));
  }

  function unlock(): void {
    if (lockTimer !== null) {
      clearTimeout(lockTimer);
      lockTimer = null;
    }
    locked = false;
  }

  function schedule(now: View): void {
    const moving = shown?.scene.progress || beside?.scene.progress;
    if (moving && online && !document.hidden && now.blowing && now.sea && now.sea.sailedMs < now.sea.lengthMs) {
      tick ??= setTimeout(progress, TICK_MS);
    } else if (tick !== undefined) {
      clearTimeout(tick);
      tick = undefined;
    }
  }

  function progress(): void {
    tick = undefined;
    if (!view || !online || document.hidden || !root.isConnected) return;
    const now = live(view, Date.now() - receivedAt);
    if (shown?.scene.progress !== undefined) {
      shown.now = now;
      shown.scene.progress(now);
    }
    if (beside?.scene.progress !== undefined) {
      beside.now = now;
      beside.scene.progress(now);
    }
    schedule(now);
  }

  function render(): void {
    if (destroyed) return;
    if (view === null || copy === null) {
      language.render(policy?.initialCopy !== undefined);
      return;
    }
    stage.hidden = false;
    // 끊긴 동안에는 시간이 흐르지 않는다.
    const now = online ? live(view, Date.now() - receivedAt) : view;
    // 해도나 일지나 창고가 열려 있으면 그것만 보이고, 아니면 새 해역·항구·전투·바다. 도착했어도 전투가 먼저다.
    const name: keyof Scenes = (wide ? null : panel) ?? (view.fog === "new" ? "fog" : view.far === "new" ? "far" : view.off === "new" ? "off" : view.sea === null ? (view.captain.ask === "new" ? "ask" : "port") : view.sea.fight !== null ? "fight" : inLast(view) ? "last" : "sea");
    // 같은 화면은 고치기만 하고, 바뀌면 앞 화면을 치운 뒤 새로 만든다.
    if (shown !== null && shown.name === name) {
      const { scene } = shown;
      shown.now = now;
      keepFocus(scene.el, () => scene.update(now, usable()));
    } else {
      const old = shown;
      let held = old !== null && old.scene.el.contains(document.activeElement);
      if (old !== null && wide && old.name === panel) { // 창이 넓어졌다. 열어 둔 화면은 고른 칸과 펼친 줄을 지닌 채 옆 칸으로 간다
        beside = { name: old.name, scene: old.scene, now: old.now };
        old.scene.el.classList.add("beside");
        held = false;
      } else if (old !== null) {
        old.scene.destroy();
        old.scene.el.remove();
      }
      const moved = old !== null && !isPanel(old.name) && !isPanel(name);
      const kept = !wide && beside?.name === name ? beside.scene : null; // 창이 좁아졌다. 옆 칸의 화면이 가운데로 온다
      if (kept !== null) {
        beside = null;
        kept.el.classList.remove("beside");
        if (kept.el.contains(document.activeElement)) held = false;
      }
      const scene = kept ?? scenes[name](env);
      shown = { name, scene, now };
      // 이어 쓰는 화면은 자리를 옮기지 않는다. 떼었다 붙이면 스크롤과 초점을 잃는다. 새 화면은 옆 칸의 앞에 놓는다.
      if (kept === null) stage.insertBefore(scene.el, beside?.scene.el ?? null);
      scene.update(now, usable());
      if (held) { // 누른 단추가 화면과 함께 사라졌다. 초점을 새 화면으로 잇는다
        scene.el.tabIndex = -1;
        scene.el.focus({ preventScroll: true });
      }
      if (moved) wipe(scene.el); // 출항과 입항. 해도와 일지는 바로 연다
      if (name === "port" && landing) scene.arrived?.();
      landing = name === "sea" || (landing && name !== "port");
    }

    renderBeside(now);
    schedule(now);
    // 새 바다가 열린 순간의 그림은 늘 낮이다(scenes/sea.ts의 fogScene).
    const region = name === "fog" ? "near" : name === "far" || name === "off" ? name : seaOf(now), light = name === "fog" || name === "far" || name === "off" ? "day" : lightNow(now, region);
    if (light !== sky.light || region !== sky.region) {
      sky = { light, region };
      behind.draw(light, region);
    }

    for (const [k, { btn }] of panelBtns) btn.setAttribute("aria-pressed", String(panel === k));
    const fullPanel = panel !== null && !wide;
    if (fullPanel || name === "fight") stage.dataset.languageLayout = fullPanel ? "panel" : "fight";
    else delete stage.dataset.languageLayout;
    power.hidden = nav.hidden = fullPanel || name === "fight";
    if (power.hidden && currentToast !== null && typeof currentToast === "object" && "saver" in currentToast) {
      clearTimeout(toastTimer);
      clearToast();
    }
    paintCommon(view);
    language.render(true);
    placeGuard();
  }

  function labelCommon(words: Copy): void {
    const { T, short } = words;
    root.ownerDocument.documentElement.lang = words.locale;
    nav.setAttribute("aria-label", T.buttons.records);
    for (const [name, { label }] of panelBtns) say(label, T.buttons[name]);
    say(saverLabel, T.buttons.saver);
    for (const [key, btn, abbreviated] of [["saver", saverBtn, saverShort], ["hold", holdBtn, holdShort]] as const) {
      const full = T.buttons[key], visible = short.get(`ui/buttons/${key}`);
      btn.setAttribute("aria-label", full);
      btn.toggleAttribute("data-tool-short", visible !== undefined && visible !== full);
      say(abbreviated, visible !== undefined && visible !== full ? visible : "");
    }
    gotoBtn.textContent = localNotices ? T.notice.confirm : T.buttons.goto;
    paintToast();
  }

  function applyCopy(next: Copy): void {
    copy = next;
    copyRevision++;
    labelCommon(next);
    if (view === null || shown === null) {
      render();
      if (shown !== null) repaint();
    } else {
      // 장면마다 마지막으로 그린 시각을 써서 진행 경로와 화면 전환을 건드리지 않는다.
      const canAct = usable();
      for (const layer of [shown, beside]) if (layer !== null) {
        const { scene, now } = layer;
        keepFocus(scene.el, () => {
          scene.refresh?.(now, canAct);
          scene.update(now, canAct);
        });
      }
      paintCommon(view);
      language.render(true);
      placeGuard();
    }
  }

  function paintCommon(view: View): void {
    const { T } = env.copy;
    const alerts = alertsOf(view), ours = [...(alerts.hull ? [T.ship.alert.hull] : []), ...(alerts.mates ? [T.ship.alert.crew] : [])];
    const news = [...(alerts.jobs ? [T.jobs.alert] : []), ...(alerts.dream ? [T.captain.done] : [])];
    markOf(panelBtns.get("log")!.btn, news.length === 0 ? null : T.list(news));
    markOf(holdBtn, ours.length === 0 ? null : T.list(ours));
    const holdWarning = holdBtn.querySelector(".bang .sr");
    if (holdWarning === null) holdBtn.removeAttribute("aria-describedby");
    else {
      holdWarning.id = "picture-hold-warning";
      holdBtn.setAttribute("aria-describedby", holdWarning.id);
    }

    // 깨진 파일을 옮기지도 못했으면 행동이 막힌다. 그 까닭도 함께 말한다. 끊긴 동안에는 흐려진 까닭을 덧붙인다.
    const locked = view.problem?.kind === "broken" && view.readOnly === true;
    const why = [...(view.problem === null ? [] : [T.problem[view.problem.kind]]), ...(locked ? [T.problem.unsaved] : []), ...(online ? [] : [T.problem.offline])].join(" ");
    const issue = [why, policy?.unavailable ? T.notice.unavailable : "", policy?.partial ? T.notice.partial : "", policy?.prefsFailed ? T.notice.prefsFailed : ""].filter(Boolean).join(" ");
    problem.hidden = !issue;
    say(problem, issue);

    if (localNotices) {
      let asking = 0, done = 0, waitingAgent: string | null = null, doneAgent: string | null = null;
      for (const { kind, agentId } of view.notices) {
        if (kind === "asking") { asking++; waitingAgent ??= agentId; }
        else { done++; doneAgent ??= agentId; }
      }
      noticeAgent = waitingAgent ?? doneAgent;
      gotoBtn.hidden = waitingAgent !== null;
      if (noticeAgent === null) say(noticeText, "");
      else {
        const name = T.notice.anonymous(noticeAgent.slice(0, 6));
        say(noticeText, waitingAgent === null ? T.notice.done(name, done - 1) : T.notice.waiting(name, asking - 1));
      }
    } else {
      const line = noticeLine(view, env.copy.T);
      noticeAgent = line?.agentId ?? null;
      say(noticeText, line?.text ?? "");
    }
    noticeBar.hidden = noticeAgent === null;
  }

  /** 은퇴해서 선장이 바뀌었거나, 저장을 잃고 새 게임으로 다시 뜬 것. 번호가 되돌아가거나 있던 항구가 없다. 안개 해역이 열려 항구가 늘어난 것은 같은 게임이다. */
  function isNewGame(a: View, b: View): boolean {
    const ports = new Set(b.ports.map((p) => p.id + p.cell));
    return b.revision < a.revision || a.captain.n !== b.captain.n || a.ports.some((p) => !ports.has(p.id + p.cell));
  }

  /** 절전 모드. 글과 단추의 움직임도 함께 멈춘다(style.css). */
  function showSaver(on: boolean): void {
    setSaver(on);
    saving = on;
    root.dataset.saver = String(on);
    saverBtn.setAttribute("aria-pressed", String(on));
  }

  function receive(m: ToFrame): void {
    if (destroyed) return;
    if (m.type === "languageState" || m.type === "languageData") {
      language.receive(m);
      return;
    }
    if (m.type === "prefs") {
      showSaver(m.saver);
      return;
    }
    if (m.type === "art") {
      loadArt(m.json).then((map) => {
        if (destroyed || map.size === 0) return;
        for (const [name, image] of map) pictures.set(name, image);
        render();
        behind.draw(sky.light, sky.region);
        repaint();
      });
      return;
    }
    // 화면은 의뢰와 항구를 번호로 기억한다. 새 게임이면 옛것이 남지 않게 화면을 새로 만든다.
    let held = false;
    if (view !== null && shown !== null && isNewGame(view, m.view)) {
      held = shown.scene.el.contains(document.activeElement) || beside?.scene.el.contains(document.activeElement) === true;
      shown.scene.destroy();
      shown.scene.el.remove();
      shown = null;
      beside?.scene.destroy();
      beside?.scene.el.remove();
      beside = null;
      landing = false;
      spot = null;
      if (panel === "retire" || panel === "dream") panel = null; // 새 바다의 항구에서 시작한다
    }
    if (copy !== null && view !== null && view.captain.n === m.view.captain.n) {
      const dream = m.view.captain.dream;
      if (dream !== null && view.captain.dream !== dream) tell("dream", DREAM_MS);
      const shard = m.view.log.findLast(e => e.k === "shard"), had = view.log.findLast(e => e.k === "shard");
      const max = copy.LINES.shard.length;
      const got = shard?.k === "shard" ? Math.min(shard.got, max) : 0;
      if (got > (had?.k === "shard" ? Math.min(had.got, max) : 0)) tell({ shard: got - 1 }, DREAM_MS);
    }
    if (localNotices && !m.online && view?.sea && m.view.sea && view.revision === m.view.revision && !m.view.sea.arrived) {
      const stopped = online ? live(view, Math.max(0, Date.now() - receivedAt)) : view;
      view = { ...m.view, sea: { ...m.view.sea, sailedMs: stopped.sea!.sailedMs } };
    } else view = m.view;
    online = m.online;
    epoch = m.epoch;
    receivedAt = Date.now();
    if (!localNotices) unlock();
    root.dataset.online = String(usable());
    const previous = saving ? shown?.scene : undefined;
    const picture = previous?.picture?.();
    render();
    if (shown !== null && (!picture || previous !== shown.scene || JSON.stringify(picture) !== JSON.stringify(shown.scene.picture?.()))) repaint();
    if (held) focusScene(); // 은퇴하면 화면이 모두 새것이다. 하던 자리를 이어 준다
  }

  if (copy !== null) labelCommon(copy);
  showSaver(false);
  resize();
  window.addEventListener("resize", resize);
  const stopResolution = watchResolution(resize);
  function visibility(): void {
    if (document.hidden) {
      clearTimeout(tick);
      tick = undefined;
    } else if (root.isConnected) render();
  }
  document.addEventListener("visibilitychange", visibility);

  /** 최종 종료. 임시 이탈(bfcache)은 여기까지 오지 않는다. 두 번 불러도 한 번만 정리한다. */
  function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    stopResolution();
    root.removeEventListener("click", guardTap, true);
    window.removeEventListener("resize", resize);
    document.removeEventListener("visibilitychange", visibility);
    root.ownerDocument.removeEventListener("keydown", keydown);
    clearTimeout(tick);
    clearTimeout(toastTimer);
    clearGuard();
    unlock();
    language.close();
    shown?.scene.destroy();
    beside?.scene.destroy();
    problem.remove();
    stage.remove();
    noticeBar.remove();
    behind.el.remove();
  }
  return { receive, unlock, render, destroy };
}
