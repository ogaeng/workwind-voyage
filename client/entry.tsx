import { useEffect, useMemo, useState, type ReactElement } from "react";
import { ComposerPill, SidebarRow } from "@getpaseo/plugin/client/ui";
import {
  useSettings,
  useWorkspaceLayout,
  type PluginComposerPillItemProps,
  type PluginSidebarItemProps,
  type PluginWorkspaceLayout,
} from "@getpaseo/plugin/client";
import { pillLabel, sidebarDelay, sidebarLabel } from "../shared/game/view";
import { recommend } from "../shared/copy/locale";
import { summaryFor } from "../shared/copy/summary";
import { languageSettings } from "../shared/prefs";
import { useSavedLocale } from "./language-settings";
import { useVoyage } from "./state";
import { voyageIcon } from "./voyage-icon";
import { deviceLocale, useAppLocale, type AppLanguage } from "./translations";

function useVoyageSummary(i18n: AppLanguage["i18n"]) {
  const app = useAppLocale(i18n);
  const recommended = useMemo(() => recommend(app, deviceLocale()), [app]);
  return summaryFor(useSavedLocale(useSettings(languageSettings), recommended));
}

/** 사이드바 줄. 서버에서 새 소식이 없어도 분이 바뀌거나 도착하면 글을 고친다. */
export function VoyageSidebar(p: PluginSidebarItemProps & AppLanguage): ReactElement {
  const { view, liveAt } = useVoyage(p.host.id);
  const summary = useVoyageSummary(p.i18n);
  const delay = view && liveAt !== null ? sidebarDelay(view) : null;
  const due = delay === null || liveAt === null ? null : liveAt + delay;
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (due === null) return;
    const id = setTimeout(() => setTick((n) => n + 1), Math.max(1, due - Date.now()));
    return () => clearTimeout(id);
  }, [due, tick]);
  const label = view === null ? summary.T.appName : sidebarLabel(view, summary);
  return (
    <SidebarRow
      icon={voyageIcon}
      label={label}
      active={p.currentScreen?.screenId === "voyage"}
      onPress={() => p.openScreen({ screenId: "voyage" })}
    />
  );
}

/** 항해 탭을 연다. 이미 있으면 그 자리에서 보이고, 접힌 우측 패널에 있으면 패널을 편다. */
export function openVoyageTab(layout: PluginWorkspaceLayout): void {
  const { tabId, paneId } = layout.open({ panelId: "voyage" });
  // 휴대폰에서는 paneId가 null이고 늘 바로 보인다. 접힌 패널은 panes에 없다.
  if (paneId !== null && !layout.get().panes.some((p) => p.tabIds.includes(tabId))) layout.explorer.show();
}

/** 대화창 위의 알약. 누르면 작업공간 탭을 연다. */
export function VoyagePill(p: PluginComposerPillItemProps & AppLanguage): ReactElement | null {
  const { view } = useVoyage(p.host.id);
  const layout = useWorkspaceLayout(p.workspaceId);
  const summary = useVoyageSummary(p.i18n);
  const pill = view === null ? null : pillLabel(view, summary);
  if (pill === null) return null;
  return (
    <ComposerPill
      icon={voyageIcon}
      label={pill.label}
      title={pill.title}
      onPress={() => {
        openVoyageTab(layout);
      }}
    />
  );
}
