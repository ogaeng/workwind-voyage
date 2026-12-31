import { readBundle } from "../shared/copy/bundle";
import { LOCALES, type Locale } from "../shared/copy/locale";
import { language } from "../shared/generated/language";
import type { LanguageFromFrame, LanguageIntent, LanguageToFrame } from "../shared/language-protocol";
import { createCopy, type Copy } from "./copy";
import { icon } from "./draw/icons";

type StateMessage = Extract<LanguageToFrame, { type: "languageState" }>;
const INTENTS = ["confirm", "temporary", "retryRead", "retryLoad", "saveAgain", "overwrite", "restore", "cancel", "open"] as const;
let nextDialog = 0;

type Intent = LanguageIntent["intent"];
type Deferred = Extract<Intent, "confirm" | "temporary" | "cancel">;
type Start = Extract<Intent, "confirm" | "temporary" | "retryLoad" | "restore" | "overwrite">;

function canStart(kind: Start, state: StateMessage["state"]): boolean {
  switch (kind) {
    case "confirm": return state.setting.status === "ready" && state.online && state.issue !== "conflict";
    case "temporary": return state.setting.status !== "loading" && state.issue !== "conflict";
    case "retryLoad": return state.issue === "loadFailed";
    case "restore": return state.setting.status === "ready" && state.temporary !== null;
    case "overwrite": return state.online && (state.setting.status === "invalid" && state.canRepair === true
      || state.setting.status === "ready" && state.issue === "conflict");
  }
}

export function languageControl(root: HTMLElement, send: (message: LanguageFromFrame) => void,
  game: readonly HTMLElement[], current: () => Copy | null, apply: (copy: Copy) => void, focusGame: () => void,
  unavailable: () => boolean) {
  const doc = root.ownerDocument;
  const overlay = doc.createElement("div");
  overlay.className = "language-overlay";
  const dialog = doc.createElement("section");
  dialog.className = "language-dialog";
  dialog.dataset.languageDialog = "";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.tabIndex = -1;
  const id = `voyage-language-${++nextDialog}`;
  const brand = doc.createElement("div");
  brand.className = "voyage-brand";
  brand.setAttribute("role", "img");
  brand.setAttribute("aria-label", "Workwind Voyage");
  brand.lang = "en";
  const title = doc.createElement("h2");
  title.id = `${id}-title`;
  dialog.setAttribute("aria-labelledby", title.id);
  const status = doc.createElement("p");
  status.setAttribute("role", "status");
  const saved = doc.createElement("p");
  const savedStart = doc.createTextNode(""), savedName = doc.createElement("span"), savedEnd = doc.createTextNode("");
  saved.append(savedStart, savedName, savedEnd);
  const choices = doc.createElement("fieldset");
  const legend = doc.createElement("legend");
  choices.append(legend);
  const radios = LOCALES.map(locale => {
    const row = doc.createElement("label");
    row.lang = locale;
    const radio = doc.createElement("input");
    radio.type = "radio";
    radio.name = id;
    radio.value = locale;
    radio.addEventListener("click", () => {
      if (locale === (queuedLocale ?? selectingLocale ?? latest?.state.draft)) intent("select", locale);
    });
    radio.addEventListener("change", () => { if (radio.checked) intent("select", locale); });
    row.append(radio, language[locale].self);
    choices.append(row);
    return { locale, radio };
  });
  const actions = doc.createElement("div");
  actions.className = "language-actions";
  const buttons = INTENTS.map(name => {
    const button = doc.createElement("button");
    button.type = "button";
    button.className = name === "confirm" || name === "temporary" || name === "overwrite" ? "act" : "act quiet";
    button.dataset.intent = name;
    button.addEventListener("click", () => { if (!button.hidden) intent(name); });
    actions.append(button);
    return { name, button };
  });
  const cancel = buttons.find(({ name }) => name === "cancel")!.button;
  dialog.append(brand, title, status, saved, choices, actions);
  overlay.append(dialog);
  overlay.hidden = true;
  root.append(overlay);

  const trigger = doc.createElement("button");
  trigger.type = "button";
  trigger.dataset.act = "language";
  trigger.setAttribute("aria-haspopup", "dialog");
  trigger.append(icon("globe"));
  let composing: Element | null = null;
  let openAfterComposition = false;
  function compositionStart(e: Event): void {
    if (e.target instanceof Element) composing = e.target;
  }
  function compositionEnd(e: Event): void {
    if (e.target !== composing) return;
    composing = null;
    if (openAfterComposition) {
      // Let the input process the completed composition before opening the modal.
      queueMicrotask(() => {
        if (composing !== null || !openAfterComposition) return;
        openAfterComposition = false;
        if (root.isConnected && latest?.state.open === false) intent("open");
      });
    }
  }
  root.addEventListener("compositionstart", compositionStart, true);
  root.addEventListener("compositionend", compositionEnd, true);
  const preserveComposition = (event: MouseEvent) => {
    if (composing?.isConnected && doc.activeElement === composing) event.preventDefault();
  };
  function openDialog(): void {
    if (composing?.isConnected && doc.activeElement === composing) openAfterComposition = true;
    else {
      openAfterComposition = false;
      intent("open");
    }
  }
  trigger.addEventListener("pointerdown", preserveComposition);
  trigger.addEventListener("mousedown", preserveComposition);
  trigger.addEventListener("click", openDialog);
  let latest: StateMessage | null = null;
  const attempted = new Set<Locale>();
  let candidate: { generation: number; requestId: number; copy: Copy } | null = null;
  let origin: HTMLElement | null = null;
  let available = false;
  // Selecting a radio or starting a transfer advances the host's request number.
  let selectingLocale: Locale | null = null;
  let starting: Start | null = null;
  let queuedLocale: Locale | null = null;
  let queuedIntent: Deferred | null = null;
  let cancelled = false;
  let closed = false;

  function intent(kind: Intent, locale?: Locale): void {
    if (closed || latest === null) return;
    const { generation, requestId, state } = latest;
    const awaiting = starting !== null || selectingLocale !== null;
    if (kind === "select") {
      if (locale === undefined || !state.open ||
        locale === (awaiting ? queuedLocale ?? selectingLocale : state.pending)) return;
      if (awaiting) {
        queuedLocale = locale;
        queuedIntent = null;
      } else {
        selectingLocale = locale;
        send({ type: "languageIntent", generation, requestId, intent: kind, locale });
      }
      render(available);
    } else if (awaiting) {
      if (kind === "confirm" || kind === "temporary" || kind === "cancel") queuedIntent = kind;
    } else {
      if (kind === "cancel") cancelled = true;
      else if (kind === "confirm" || kind === "temporary" || kind === "retryLoad" || kind === "restore" || kind === "overwrite") {
        if (!canStart(kind, state)) return;
        starting = kind;
      }
      send({ type: "languageIntent", generation, requestId, intent: kind });
      if (starting !== null) render(available);
    }
  }

  function focusable(): HTMLElement[] {
    const checked = choices.hidden ? undefined : radios.find(({ radio }) => radio.checked)?.radio;
    const out: HTMLElement[] = checked === undefined ? [] : [checked];
    for (const { button } of buttons) if (!button.hidden && !button.disabled) out.push(button);
    return out;
  }

  function focusFirst(): void {
    const target = focusable()[0] ?? dialog;
    target.focus({ preventScroll: true });
    if (target !== dialog) (target.closest("label") ?? target).scrollIntoView({ block: "nearest" });
  }

  function outsideClick(e: MouseEvent): void {
    if (!overlay.hidden && !dialog.contains(e.target as Node | null)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }
  root.addEventListener("click", outsideClick, true);
  function trapKeydown(e: KeyboardEvent): void {
    if (overlay.hidden || !root.isConnected) return;
    if (e.key === "Escape") {
      e.stopImmediatePropagation();
      if (e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      if (!cancel.hidden) intent("cancel");
    } else if (e.key === "Tab") {
      e.preventDefault();
      e.stopImmediatePropagation();
      const order = focusable(), active = doc.activeElement;
      const at = active instanceof HTMLElement ? order.indexOf(active) : -1;
      const next = at === -1 ? (e.shiftKey ? order.at(-1) : order[0])
        : order[(at + (e.shiftKey ? -1 : 1) + order.length) % order.length];
      (next ?? dialog).focus();
    } else if (!dialog.contains(e.target as Node | null)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }
  doc.addEventListener("keydown", trapKeydown, true);
  function keepFocus(e: FocusEvent): void {
    if (!overlay.hidden && root.isConnected && !dialog.contains(e.target as Node | null)) {
      focusFirst();
    }
  }
  doc.addEventListener("focusin", keepFocus);

  function render(ready: boolean): void {
    if (closed) return;
    available = ready;
    const state = latest?.state;
    const copy = current(), applied = copy?.locale;
    brand.hidden = copy !== null;
    const visible = !ready || state?.open === true;
    const wasVisible = !overlay.hidden;
    trigger.disabled = latest === null;
    const triggerTitle = language[applied ?? state?.recommended ?? "en"].title;
    if (trigger.getAttribute("aria-label") !== triggerTitle) trigger.setAttribute("aria-label", triggerTitle);
    if (!visible) {
      if (wasVisible) {
        overlay.hidden = true;
        for (const el of game) el.inert = false;
        const restore = origin;
        origin = null;
        if (restore?.isConnected && !restore.closest("[hidden], :disabled") && restore.checkVisibility?.({ visibilityProperty: true }) !== false) {
          restore.focus({ preventScroll: true });
          if (doc.activeElement !== restore) focusGame();
        } else focusGame();
      }
      return;
    }

    const selecting = state?.open === true && state.setting.status !== "loading";
    const draft = queuedLocale ?? selectingLocale ?? state?.draft;
    const locale = applied ?? (selecting ? state.recommended : state?.pending ?? state?.applied) ?? state?.recommended ?? "en";
    const helpLocale = selecting ? draft ?? locale : locale;
    const words = language[locale], help = language[helpLocale];
    const readySetting = state?.setting.status === "ready" ? state.setting : null;
    const badSetting = state?.setting.status === "invalid" || state?.setting.status === "error";
    const issue = state?.issue;
    const pending = state?.pending != null || starting !== null;
    const temporary = state?.temporary != null;
    const conflict = issue === "conflict";
    const offline = state?.online === false;
    const canRepair = state?.setting.status === "invalid" && state.canRepair === true && state.online;
    const sameTemporary = temporary && state.temporary === draft;
    const reopening = !selecting && !ready && state !== undefined && state.setting.status !== "loading" && !pending && state.applied === null;
    const problem = !ready && unavailable() ? copy?.T.notice.unavailable : undefined;
    const readProblem = badSetting ? (state.setting.status === "invalid" ? words.invalid : words.readFailed) : "";
    const message = pending ? help.loading
      : (selecting || reopening) && issue != null ? words[issue]
      : (selecting || reopening) && badSetting ? readProblem
      : selecting ? offline ? words.offline : ""
      : state === undefined || state.setting.status === "loading" ? words.reading : reopening ? words.choose : words.loading;

    dialog.lang = locale;
    if (title.textContent !== words.title) title.textContent = words.title;
    if (status.textContent !== (problem ?? message)) status.textContent = problem ?? message;
    status.lang = pending && problem === undefined ? helpLocale : locale;
    legend.lang = helpLocale;
    if (legend.textContent !== help.choose) legend.textContent = help.choose;
    choices.hidden = !selecting;
    if (selecting) for (const { locale, radio } of radios) radio.checked = locale === draft;
    saved.hidden = !selecting || (!conflict && !temporary) || readySetting === null;
    if (!saved.hidden && readySetting !== null) {
      const [before, after] = words.saved.split("{language}");
      const stored = readySetting.locale;
      const name = stored === null ? words.unset : language[stored].self;
      if (savedStart.data !== before) savedStart.data = before;
      if (savedEnd.data !== after) savedEnd.data = after;
      if (savedName.textContent !== name) savedName.textContent = name;
      savedName.lang = stored ?? locale;
    }
    for (const { name, button } of buttons) {
      const shown = name === "open" ? reopening : name === "cancel" ? state?.open === true && (selecting || ready) : selecting && (
        (name === "confirm" && readySetting !== null && !offline && !sameTemporary && !conflict)
        || (name === "temporary" && (offline || badSetting) && !sameTemporary && !conflict)
        || (name === "retryRead" && badSetting) || (name === "retryLoad" && issue === "loadFailed")
        || (name === "saveAgain" && sameTemporary && readySetting !== null && !offline && !conflict)
        || (name === "overwrite" && (canRepair || (conflict && readySetting !== null && !offline)))
        || (name === "restore" && temporary && readySetting !== null && readySetting.locale !== state.applied)
      );
      button.hidden = !shown;
      button.disabled = (pending && selectingLocale === null && name !== "cancel")
        || (selectingLocale !== null && name !== "confirm" && name !== "temporary" && name !== "cancel");
      const draftAction = name === "confirm" || name === "temporary";
      const label = name === "open" ? words.title : (draftAction ? help : words)[name];
      button.lang = draftAction ? helpLocale : locale;
      if (button.textContent !== label) button.textContent = label;
    }

    if (!wasVisible) {
      const active = doc.activeElement;
      origin = active instanceof HTMLElement && root.contains(active) ? active : null;
      overlay.hidden = false;
      for (const el of game) el.inert = true;
    }
    const active = doc.activeElement;
    if (!dialog.contains(active) || active?.closest("[hidden], :disabled")) {
      focusFirst();
    } else if (active === dialog && selecting) focusFirst();
  }

  function commitCandidate(): void {
    if (candidate === null || latest === null) return;
    const { generation, requestId, state } = latest;
    const { copy } = candidate;
    if (candidate.generation === generation && state.applied === copy.locale) {
      candidate = null;
      apply(copy);
    } else if (candidate.generation !== generation || candidate.requestId !== requestId || state.pending !== copy.locale) {
      candidate = null;
    }
  }

  function receive(m: LanguageToFrame): void {
    if (closed) return;
    if (m.type === "languageState") {
      const newGeneration = latest?.generation !== m.generation;
      if (latest !== null && (m.generation < latest.generation || (!newGeneration && m.requestId < latest.requestId))) return;
      const advanced = newGeneration || latest?.requestId !== m.requestId;
      if (advanced) {
        attempted.clear();
        cancelled = false;
      }
      latest = m;
      commitCandidate();

      if (!m.state.open || newGeneration) {
        selectingLocale = queuedLocale = queuedIntent = starting = null;
      } else if ((advanced && (selectingLocale !== null || starting !== null)) || (starting !== null && !canStart(starting, m.state))) {
        const target = queuedLocale ?? selectingLocale;
        const action = queuedIntent;
        starting = selectingLocale = queuedLocale = queuedIntent = null;
        if (target !== null && target !== m.state.draft && action !== "cancel") {
          intent("select", target);
          if (action !== null) intent(action);
        } else if (action !== null) intent(action);
      }
      render(available);
      return;
    }
    if (latest === null || latest.generation !== m.generation || latest.requestId !== m.requestId) return;
    const { state } = latest;
    const before = current();
    if (attempted.has(m.locale)) return;
    if (state.pending !== m.locale) {
      if (before?.locale === m.locale || state.applied !== m.locale) return;
    } else if (state.applied !== m.locale && (selectingLocale !== null || starting !== null || cancelled)) return;
    attempted.add(m.locale);
    let ok = before?.locale === m.locale;
    if (!ok) {
      try {
        const copy = createCopy(readBundle(m.json, m.locale));
        candidate = { generation: m.generation, requestId: m.requestId, copy };
        ok = true;
      } catch { /* Keep the current language until a complete bundle passes. */ }
    }
    send({ type: "languageResult", generation: m.generation, requestId: m.requestId, locale: m.locale, ok });
    // Replayed data already has an applied state; new candidates wait for host acceptance.
    commitCandidate();
  }

  /** 최종 종료. 창과 루트·문서 리스너를 모두 철거하고 늦은 의도와 응답은 받지 않는다. */
  function close(): void {
    if (closed) return;
    closed = true;
    root.removeEventListener("compositionstart", compositionStart, true);
    root.removeEventListener("compositionend", compositionEnd, true);
    root.removeEventListener("click", outsideClick, true);
    doc.removeEventListener("keydown", trapKeydown, true);
    doc.removeEventListener("focusin", keepFocus);
    trigger.removeEventListener("pointerdown", preserveComposition);
    trigger.removeEventListener("mousedown", preserveComposition);
    trigger.removeEventListener("click", openDialog);
    overlay.remove();
  }

  return { trigger, render, receive, close, blocked: () => !overlay.hidden, contains: (target: EventTarget | null) => dialog.contains(target as Node | null) };
}
