# Release notes

## 0.1.1 — Reconnection and display fixes

- Paseo waits for fresh voyage data after reconnecting and rejects actions sent by a previous server session. Update the plugin's client and server files together, reload or re-enable the plugin, then reopen the game on each device.
- Ship and map graphics recover after a display scale change or a canvas reset. Closing the game releases its timers and subscriptions.
- Orca rechecks Power Saver after overlapping changes fail or are canceled. Look for the sailboat in the right sidebar.

Existing saves work without conversion.

## 0.1.0 — Public beta

- Sail while agents work in Paseo or Orca Desktop. Overlapping work counts once. Encounters wait for your decision.
- Trade, explore four seas, recruit a crew, customize your ship, and fight at sea. Retire a captain and begin another voyage.
- Switch between English, Korean, Simplified Chinese, Traditional Chinese, and Japanese without changing your progress or chosen names.
- Check missing goods before the final voyage. Market warnings leave the decision to sell up to you.

### Before installing

Choose one [host](README.md#install). The two hosts keep separate local saves. If you played a development build, [back up the entire save folder](PRIVACY.md#backup-and-recovery) and disable that build before installing another copy. Do not let two installations write to the same folder.
