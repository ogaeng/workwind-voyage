import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import { HtmlFrame, type HtmlFrameErrorEvent, type HtmlFrameHandle } from "@getpaseo/plugin/client/ui";
import { useHosts, useRpc, useSettings, useWorkspaceLayout, type PluginScreenProps, type PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { artRpc, localeRpc } from "../shared/contracts";
import { recommend } from "../shared/copy/locale";
import { summaryFor } from "../shared/copy/summary";
import { languageSettings, prefsSettings } from "../shared/prefs";
import { fromFrameSchema } from "../shared/frame-protocol";
import { sidebarLabel } from "../shared/game/view";
import { createFrameLink } from "./frame-link";
import { frameHtml } from "./generated/frame-html";
import { createLanguageSession, type LanguageSession } from "./language";
import { createLanguageSettings, useSavedLocale, type LanguageSettings } from "./language-settings";
import { nextSave, type Attempt, type Choice } from "./saver";
import { useVoyage } from "./state";
import { connectionHelp, deviceLocale, useAppLocale, type AppLanguage } from "./translations";
import { webLanguageWriteLock } from "./web";

/** Game이 호스트에서 읽는 것. 전체 화면과 작업공간 탭이 함께 제공한다. */
type GameHost = Pick<PluginScreenProps, "theme" | "layout" | "navigation" | "host"> & AppLanguage & {
  panelRevision?: number;
  panelAttention?: 0 | 1 | 2;
};

/** 항해 웹 화면(HtmlFrame)과 서버 상태를 잇는 부품. 화면과 탭에서 함께 쓰인다. */
export function Game(p: GameHost): ReactElement {
  const { view, seq, online, epoch, act, seen, subscriptionFailed } = useVoyage(p.host.id);
  const hostStatus = useHosts().find(({ serverId }) => serverId === p.host.id)?.status;
  // 언어 RPC는 엔진이 첫 항해 상태를 준비하는 동안에도 응답할 수 있다.
  const languageOnline = hostStatus === undefined ? online : hostStatus === "online";
  const frameRef = useRef<HtmlFrameHandle | null>(null);
  /** 웹 화면이 ready를 보낸 횟수. 새로 뜰 때마다 올라가 state를 다시 보낸다. */
  const readyCount = useRef(0);
  /** 웹 화면이 script·load·navigation 오류로 깨졌는지. */
  const [frameFailed, setFrameFailed] = useState(false);
  /** 바꿀 때마다 HtmlFrame을 새로 만든다(다시 열기). */
  const [frameKey, setFrameKey] = useState(0);
  const acceptingFrame = useRef<number | null>(0);
  const sendArt = useRpc(artRpc);
  const callArt = useRef(sendArt);
  callArt.current = sendArt;
  const [link] = useState(() => createFrameLink((pack) => callArt.current({ pack }), (message) => frameRef.current?.postMessage(message)));

  const sendLocale = useRpc(localeRpc);
  const callLocale = useRef(sendLocale);
  const deviceSettings = useSettings(languageSettings);
  const app = useAppLocale(p.i18n);
  const device = useMemo(deviceLocale, [app]);
  const recommended = useMemo(() => recommend(app, device), [app, device]);
  const savedLocale = useSavedLocale(deviceSettings, recommended);
  const language = useRef<{ session: LanguageSession; settings: LanguageSettings } | null>(null);
  const afterSettingsCommit = useRef<(() => void) | null>(null);
  const [, refreshSettings] = useState(0);
  const [writeLock] = useState(() => webLanguageWriteLock(p.layout.platform));

  useLayoutEffect(() => {
    const settings = createLanguageSettings((next) => session.settings(next), (done) => {
      afterSettingsCommit.current = done;
      refreshSettings((n) => n + 1);
    }, writeLock);
    const session = createLanguageSession({
      post: link.postLanguage,
      load: (locale) => callLocale.current({ locale }),
      save: settings.save,
      repair: settings.repair,
      reload: () => { void settings.reload(); },
    });
    language.current = { session, settings };
    return () => {
      session.close();
      settings.close();
      link.detachFrame();
      language.current = null;
      const done = afterSettingsCommit.current;
      afterSettingsCommit.current = null;
      done?.();
    };
  }, [link, writeLock]);

  useLayoutEffect(() => {
    language.current?.session.recommendation(app, device);
  }, [app, device]);
  useLayoutEffect(() => {
    callLocale.current = sendLocale;
    language.current?.session.online(languageOnline);
  }, [sendLocale, languageOnline]);
  useLayoutEffect(() => {
    language.current?.settings.observe(deviceSettings);
    const done = afterSettingsCommit.current;
    afterSettingsCommit.current = null;
    done?.();
  });

  useEffect(() => {
    const settings = language.current?.settings;
    if (settings === undefined) return;
    // 앱으로 돌아오면 한 번 읽는다. 언어 전용 확인 주기는 두지 않는다.
    const subscription = AppState?.addEventListener?.("change", (next) => {
      if (next === "active") void settings.reload();
    });
    return () => subscription?.remove();
  }, []);

  const previousAttention = useRef(0);
  useEffect(() => {
    const attention = p.panelAttention;
    if (attention === undefined || attention > previousAttention.current) void language.current?.settings.reload();
    previousAttention.current = attention ?? 0;
  }, [p.panelAttention]);

  useEffect(() => {
    if (p.panelRevision !== undefined) void language.current?.settings.reload();
  }, [p.panelRevision]);

  // 읽지 못하면 절전하지 않는 것으로 본다. 게임은 설정 없이도 돈다.
  const prefs = useSettings(prefsSettings);
  const saver = prefs.status === "ready" && prefs.values.saver;
  const revision = prefs.status === "ready" ? prefs.revision : null;
  /** 누른 값. 저장될 때까지 들고 있어, 빠르게 거듭 눌러도 마지막 것이 남는다. */
  const [want, setWant] = useState<Choice | null>(null);
  const tried = useRef<Attempt | null>(null);
  useEffect(() => {
    const next = nextSave(want, tried.current, saver, revision, prefs.saving);
    if (next === "clear") setWant(null);
    // save면 선택과 번호가 있다. 뒤의 null 검사는 타입을 좁히기 위한 것이다.
    if (next !== "save" || want === null || revision === null) return;
    tried.current = { want, revision };
    void prefs.save(want, revision);
  }, [want, revision, saver, prefs.saving]);

  const visibleSaver = prefs.status === "ready" ? want?.saver ?? saver : null;
  useEffect(() => {
    link.sync({ readyCount: readyCount.current, view, seq, online, epoch, saver: visibleSaver });
  }, [link, view, seq, online, epoch, visibleSaver]);

  /** 웹 화면을 쓸 수 있나: HtmlFrame이 있고, 깨지지 않았다. */
  const canUseFrame = HtmlFrame !== undefined && !frameFailed;

  const onMessage = (message: unknown): void => {
    const host = language.current;
    if (host === null || acceptingFrame.current !== frameKey) return;
    const parsed = fromFrameSchema.safeParse(message);
    if (!parsed.success) return;
    const msg = parsed.data;
    if (msg.type === "ready") {
      link.sync({ readyCount: ++readyCount.current, view, seq, online, epoch, saver: visibleSaver });
      host.session.ready();
    } else if (msg.type === "languageIntent" || msg.type === "languageResult") {
      if (link.isReady()) host.session.receive(msg);
    } else if (msg.type === "action") {
      // 받은 실행 번호를 그대로 돌려준다. 최신 번호로 덧씌우지 않는다.
      void act(msg.action, msg.revision, msg.epoch);
    } else if (msg.type === "prefs") {
      setWant({ saver: msg.saver });
    } else if (msg.type === "goto") {
      p.navigation?.openAgent({ agentId: msg.agentId });
      void seen(msg.agentId);
    }
  };

  const onError = (event: HtmlFrameErrorEvent): void => {
    // csp와 message는 무시한다. script·load·navigation만 다시 열기로 바꾼다.
    if (acceptingFrame.current === frameKey && (event.type === "script" || event.type === "load" || event.type === "navigation")) {
      acceptingFrame.current = null;
      link.detachFrame();
      setFrameFailed(true);
    }
  };

  const bg = p.theme.colors.surface0;
  const fg = p.theme.colors.foreground;
  const border = p.theme.colors.border;
  const sm = Math.max(14, p.theme.fontSize?.sm ?? 14); // 글은 14px보다 작지 않게
  const locale = !canUseFrame ? language.current?.session.state().applied ?? savedLocale : savedLocale;
  const summary = summaryFor(locale);

  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      {subscriptionFailed && (
        <Text accessibilityLanguage={locale} style={{ color: fg, fontSize: sm, padding: 8 }}>
          {connectionHelp[locale]}
        </Text>
      )}
      {canUseFrame ? (
        <HtmlFrame ref={frameRef} key={frameKey} html={frameHtml} fill onMessage={onMessage} onError={onError} />
      ) : (
        <View style={{ alignSelf: "center", width: "100%", maxWidth: 560, padding: 24 }}>
          <Text accessibilityLanguage={locale} style={{ color: fg, fontSize: sm }}>
            {view === null ? summary.T.appName : sidebarLabel(view, summary)}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              acceptingFrame.current = frameKey + 1;
              setFrameFailed(false);
              setFrameKey(frameKey + 1);
              void language.current?.settings.reload();
            }}
            style={{
              minHeight: 44,
              justifyContent: "center",
              alignSelf: "flex-start",
              marginTop: 12,
              paddingHorizontal: 14,
              borderRadius: 8,
              borderWidth: 1,
              borderColor: border,
            }}
          >
            <Text accessibilityLanguage={locale} style={{ color: fg, fontSize: sm }}>{summary.T.buttons.reopen}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

/** 전체 화면 항해. */
export function VoyageScreen(p: PluginScreenProps & AppLanguage): ReactElement {
  return <Game key={p.host.id} {...p} />;
}

/** 작업공간 탭 항해. */
export function VoyagePanel(p: PluginWorkspacePanelProps & AppLanguage): ReactElement {
  const tabId = p.tab.id;
  const attention = useWorkspaceLayout(p.workspaceId, (layout) =>
    layout.focusedTabId === tabId ? 2 : layout.panes.some((pane) => pane.activeTabId === tabId) ? 1 : 0,
  );
  return <Game key={p.host.id} {...p} panelAttention={attention} panelRevision={p.revision} />;
}
