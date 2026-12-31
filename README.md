# <img src="art/brand/workwind.png" width="381" alt="Workwind Voyage">

**English** · [한국어](README.ko.md) · [简体中文](README.zh-Hans.md) · [繁體中文](README.zh-Hant.md) · [日本語](README.ja.md)

**Your agents work. Your ship sails.** Workwind Voyage is a silent pixel-art sailing game for [Paseo](https://paseo.sh) and [Orca Desktop](https://github.com/stablyai/orca). Send your agents a task, pick a destination, and set sail. When work stops, the wind dies down. When something happens at sea, the crew waits for your decision.

[Website](https://workwind.ogaeng.com/) · [Watch trailer (20s)](https://youtu.be/FzCUMDDzJHE) · [Install](#install) · [Saves and privacy](#saves-and-privacy) · [Release notes](CHANGELOG.md)

<p align="center">
  <img src="docs/screens/en/sea.webp" width="32%" alt="Sailing to Distant Chimes">
  <img src="docs/screens/en/market.webp" width="32%" alt="Trading at the Glass Bay market">
  <img src="docs/screens/en/fight.webp" width="32%" alt="Fighting the Red Sails">
</p>

## Your first voyage

- Trade between ports and take commissions to pay for supplies. Explore four seas and name hidden islands.
- Recruit a crew and outfit your ship. Read your opponent’s next move before you fire, dodge, or board.
- Check the final voyage list for missing goods and ports where you’ve seen them. The market warns you before you sell supplies you’ll need, but the choice is yours.
- Fulfill your captain’s dream, retire, and leave a log for the next captain.

Choose English, Korean, Simplified Chinese, Traditional Chinese, or Japanese at launch. The globe button changes the language without changing your progress or the names you’ve chosen.

## Install

Choose **one** host. The apps keep separate saves. Extract the distribution to a folder you trust. Run the command for your host from that folder in a POSIX shell. No separate game build is needed for a packaged release.

### Paseo 0.22.3 or later

**Updating to 0.1.1?** Replace the server and client files together in the daemon's plugin folder, using the same release. Run `paseo plugin reload workwind-voyage` on the daemon host. If you disabled the plugin for backup, run `paseo plugin enable workwind-voyage` instead. Close and reopen the game on every connected device. Older clients cannot communicate with the new server.

Paseo plugins run without a sandbox and can access files, credentials, and the network on the daemon host. **Only install code you trust.**

On the machine running the daemon, enable **Settings → Plugins → Enable plugins**. From the folder containing `paseo-plugin.json`, run:

```sh
paseo plugin add "$PWD"
```

Keep the folder in place. Open the game in the sidebar or a workspace tab. Connect to the same daemon from your phone to continue playing. Language preferences are per device.

To remove the plugin, run `paseo plugin remove workwind-voyage`. Your save remains on the daemon host.

### Orca Desktop 1.4.324 or later

First select **Settings → Plugins → Turn on plugins**. On Linux, use `orca-ide` instead of `orca` in your terminal.

The following command was tested on 1.4.324. Run it from the folder containing `orca-plugin.json`, `worker.mjs`, and `panel.html`. If you only have the source, [build the package first](CONTRIBUTING.md#build-for-orca).

```sh
orca plugin install "$PWD"
```

The worker runs with your user account’s permissions. Check the folder and requested access before running the approval command Orca prints. Open **Workwind Voyage** in the right panel. You can close the panel while you work. Windows in the same profile share a ship and language preference.

If language files won’t load, enable `experimentalPluginIsolatedFrames` and reopen the panel. If you set `ORCA_PLUGIN_ISOLATED_FRAMES=0`, unset it and restart Orca. To uninstall, back up your save, then remove the plugin under **Settings → Plugins**.

## Saves and privacy

The game uses agent status, not chat messages or file contents. It makes no model calls and sends no telemetry. Paseo saves can contain task titles, identifiers, and time worked. Orca stores substitute identifiers instead of titles or paths. **Don’t post saves or unredacted screenshots in issues.**

Before updating or restoring, disable the plugin on the Paseo daemon or quit Orca, then copy the entire save folder. Closing a tab is not enough. See [save locations, backups and recovery](PRIVACY.md).

## Help and contributions

Use **Issues → New issue** for a bug or suggestion. For sensitive reports, follow the [security policy](SECURITY.md). See [Contributing](CONTRIBUTING.md) for local builds and tests.

## Credits

Generative AI was used for writing, artwork, and code. The game’s original text, artwork, and code are available under the [MIT License](LICENSE). The Orca package includes a separate license for Zod.
