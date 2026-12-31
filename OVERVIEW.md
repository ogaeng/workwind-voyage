Workwind Voyage is a silent pixel art sailing game for the Paseo sidebar and workspace tabs. Choose a destination and your AI agents’ working time becomes the wind in your sails. Overlapping work counts only once. When all your agents stop, your ship pauses. If you run into trouble at sea, the crew waits for your decision.

Trade between ports, hire crew, explore four seas and name the islands you discover. Read your opponent’s next move in naval battles. After completing a captain’s dream, you can retire and start another voyage.

[Watch 20 seconds of gameplay on YouTube](https://youtu.be/FzCUMDDzJHE)

## Getting started

Use Paseo 0.22.3 or later with plugins enabled on the daemon. The game needs no separate account, API key or external tool. Open it from the sidebar and choose English, Korean, Simplified Chinese, Traditional Chinese or Japanese. The globe button changes the language on this device. Connect to the same daemon from another device to continue your voyage.

## Data and permissions

Paseo plugins run without a sandbox on the daemon host. The game observes agent activity and uses task titles for notifications. It stores progress, time worked, task titles and identifiers for agents, workspaces, turns and pending approvals in the daemon’s plugin data folder. Retired captains’ backups may retain older titles. Anyone who can open the game on the same daemon shares the voyage.

The game does not read chat messages, terminal transcripts or working files. It sends no prompts or tool results to model providers, starts no agents and collects no analytics. Removing the plugin leaves the saved voyage on the daemon host.
