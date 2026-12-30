# Contributing to Workwind Voyage

For gameplay bugs and ideas, use **Issues → New issue**. For private matters, see [Security](SECURITY.md). To discuss a translation, include the language, where the line appears, and a suggested replacement. Use invented names and redact screenshots.

## Local setup

Use Node.js 24.14 or later and npm. Run the following from the repository root:

```sh
npm ci
npm run typecheck
npm test -- tests/client/frame-link.test.ts --maxWorkers=1
```

Choose tests that exercise your change. `npm run check` runs the type checks and the full test suite. To limit CPU usage, run `npm run typecheck` followed by `npm test -- --maxWorkers=1` instead.

## What to change

| Area | Source | Regenerate |
| --- | --- | --- |
| Sailing, trade, combat and saves | `shared/game/`, `shared/schema.ts` | `npm run build:frame` for changes used by the frame |
| Text and translations | `shared/content/`, `shared/copy/`, `locales/`, `scripts/i18n/` | `npm run build:frame` |
| Shared UI and wordmark | `frame/`, `art/brand/workwind.png` | `npm run build:frame` |
| Game artwork | WebP packs in `art/` | `npm run build:art` |
| Paseo integration | `client/`, `server/`, `index.client.tsx`, `index.server.ts` | Check with the relevant host tests |
| Orca integration | `orca/`, `desktop/` | Build a fresh package as below |

Edit sources rather than generated bundles. Keep game rules independent of the display language. Preserve placeholders, quantities, unrevealed names, and the difference between a possible outcome and a guaranteed one. Do not mark translations reviewed without checking them against the source.

## Build for Orca

Use Orca Desktop 1.4.324 or later and enable **Settings → Plugins → Turn on plugins**. On Linux, replace `orca` with `orca-ide` in CLI commands. With dependencies installed, use an empty temporary directory so you do not overwrite a folder already watched by Orca:

```sh
out=$(mktemp -d) && npm run build:orca -- "$out"
```

After a successful build, `orca plugin validate "$out"` checks the package on a compatible CLI. To install that build, use `orca plugin install "$out"` and verify the permissions before approval. Development links can pick up modified code without asking again. Do not connect an untrusted folder.

## Before submitting

- Test with a separate Paseo daemon home or Orca profile and fictional saves. Never restart a shared daemon to run tests.
- Check the relevant host and a narrow screen. For text changes, verify that switching languages preserves the current action and focus.
- Describe the user-visible change, what you tested, and any environment you could not check. Do not attach private logs, recordings, saves, or local configuration.
- Include only work you have permission to contribute under the [MIT License](LICENSE). Keep third-party license notices intact.
