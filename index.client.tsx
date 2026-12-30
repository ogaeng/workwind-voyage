import type { PluginClientContext } from "@getpaseo/plugin/client";
import { voyageTranslations } from "./client/translations";
import { voyageIcon } from "./client/voyage-icon";
import { openVoyageTab, VoyagePill, VoyageSidebar } from "./client/entry";
import { VoyagePanel, VoyageScreen } from "./client/game";

export default function contribute(client: PluginClientContext) {
  const { i18n } = client;
  const title = voyageTranslations.message("appName");
  const cleanups = [
    client.addSidebarHeaderItem({ id: "voyage", title, Component: (p) => <VoyageSidebar {...p} i18n={i18n} /> }),
    client.addComposerPillItem({ id: "voyage", title, Component: (p) => <VoyagePill {...p} i18n={i18n} /> }),
    client.addScreen({ id: "voyage", title, Component: (p) => <VoyageScreen {...p} i18n={i18n} /> }),
    client.addWorkspacePanel({
      id: "voyage", title, icon: voyageIcon, locations: ["workspace", "explorer"], minWidth: 320,
      Component: (p) => <VoyagePanel {...p} i18n={i18n} />,
    }),
    client.addCommandCenterItem({
      id: "open-voyage",
      title: voyageTranslations.message("openVoyage"),
      icon: voyageIcon,
      context: "global",
      onSelect: (ctx) => {
        ctx.openScreen({ screenId: "voyage" });
      },
    }),
    client.addCommandCenterItem({
      id: "open-voyage-tab",
      title: voyageTranslations.message("openVoyageTab"),
      icon: voyageIcon,
      context: "workspace",
      onSelect: (ctx) => {
        openVoyageTab(ctx.workspaceLayout);
      },
    }),
  ];
  return () => {
    for (const cleanup of cleanups) void cleanup();
  };
}
