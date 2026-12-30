# Privacy and local saves

Workwind Voyage uses agent activity to move your ship and show notifications. The game does not read chat messages, terminal transcripts, or the contents of your working files. It does not start agents, approve requests, make model calls, or send analytics to the developer. Your host app and its providers have their own data practices.

## Where your data goes

Both hosts save your captain, chosen names, cargo, progress, voyage history, and activity timing on the computer running the plugin. The apps do not sync saves with one another. A remote Paseo daemon stores your save on the **daemon host**, not on the phone or browser you use to play.

| Host | Save folder | Activity data |
| --- | --- | --- |
| Paseo | `$PASEO_HOME/plugin-data/workwind-voyage/` (default `~/.paseo/plugin-data/workwind-voyage/`) | Agent, workspace and turn IDs, child task status, time worked, pending approval request IDs, and task titles for notifications. |
| Orca Desktop | `workwind-voyage/` inside the [active profile](#orca-profile-locations) | The worker reads workspace and agent listings and status changes. The save uses substitute identifiers instead of task titles and paths. These identifiers can still link activity across sessions. |

Paseo remembers your language per device. Orca stores your language and power-saving preference in profile settings, separate from the voyage file. Disabling the plugin stops further observation; closing a panel alone does not.

## Orca profile locations

Orca supplies `ORCA_USER_DATA_PATH` to the worker. It may be unset in your terminal. For the default desktop profile, look for the save folder here:

- macOS: `~/Library/Application Support/orca/workwind-voyage/`
- Windows: `%APPDATA%\orca\workwind-voyage\`
- Linux: `~/.config/orca/workwind-voyage/`, or `$XDG_CONFIG_HOME/orca/workwind-voyage/` if set.

For a custom profile, check the user data directory selected in your launch configuration, not the default path. Look inside its `workwind-voyage/` folder for `voyage.json` and confirm the captain and last modification date before replacing anything. Don't share the rest of the profile.

## Backup and recovery

**Make a fresh backup before every upgrade**, including after playing on a restored older version. The automatic `voyage.v<number>.json` copy is made once per save format. A valid existing copy is not refreshed and may be older than your latest progress.

1. Disable the plugin on the Paseo daemon or quit Orca completely. Close other instances that use the same save.
2. Copy the **entire folder** to a private location. Keep the original intact until you have verified the copy.
3. To restore, move the current folder aside and put a known-good copy from the same host back at the original path. Use a game version that supports that save. Do not edit the version number or overwrite a newer save with an older build.
4. Restart the plugin or app. Check the captain, cargo and location before discarding any copy.

`voyage.json` is the active save. `voyage.captain-<number>.json` holds a retired captain’s record. `voyage.v<number>.json` preserves a previous save format. Entries starting with `voyage.broken-` preserve damaged data. If a backup path is occupied by a directory or an unreadable file, the game may open read-only. After making a full copy, move the conflicting entry aside and try again.

## Retention and sharing

Removing the plugin is not a reliable way to erase records. To remove local voyage data, stop the plugin first, then remove only its save folder and any private backups you no longer need. Manage separate preferences in the host. Deleting local copies does not erase data in host histories, shared screenshots or system backups.

Old backups may contain task titles no longer shown in the game. Never attach save files, credentials or unredacted screenshots to a public issue. Use fictional examples. For accidental disclosure, follow [Security](SECURITY.md).
