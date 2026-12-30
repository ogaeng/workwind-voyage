# Reporting a security issue

Please do not post sensitive details in public issues, pull requests, or screenshots.

1. In this repository, open **Security → Advisories → Report a vulnerability** if available. Otherwise, open a public issue asking only for a private contact channel. Do not describe the issue there.
2. In the private report, include the game and host versions, operating system, installation method, expected behavior, observed impact, and minimal steps using fictional data.
3. Omit credentials, access tokens, private paths, real task titles, and save files. If a credential was exposed, revoke or rotate it at its provider immediately. Removing the post alone is not enough.

If you suspect an unsafe installation, disable the plugin on the host, not just the game panel. Keep a private [backup](PRIVACY.md#backup-and-recovery) before attempting recovery. Paseo plugins are not sandboxed; Orca runs the worker with your user account’s permissions. Review the source and permissions before enabling either plugin.

For ordinary gameplay bugs, use the bug report form under **Issues**.
