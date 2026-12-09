---
"@monicon/core": major
"@monicon/cli": major
"@monicon/vite": major
"@monicon/rollup": major
"@monicon/webpack": major
"@monicon/rspack": major
"@monicon/esbuild": major
"@monicon/metro": major
"@monicon/nuxt": major
---

Monicon 3.0 rewrites the engine. Your config, plugins and loaders keep working; see the 3.0 migration guide.

Breaking changes:

- Every package needs Node.js 22.19 or later.
- The undocumented `@monicon/core/utils` entry point is removed. Use `bootstrap({ requireConfigFile: true })` to require a config file; `getComponentName` is now exported from `@monicon/core/plugins`.
- A `content` function of the generic plugin that throws now fails the generation with a `PluginError` instead of skipping the icon.
- Errors that stop a generation are named Monicon errors (`InvalidIconNameError`, `InvalidConfigError`, `ConfigFileNotFoundError`, `ConfigLoadError`, `IconSetFetchError`, `LoaderError`, `PluginError`, `FileWriteError`), with the 2.x wording (without the `[Monicon]` prefix). Check them with the new `isMoniconError()`.
- `bootstrap()` resolves to a handle with `stop()` instead of `undefined`.
- In watch mode, a failed first generation no longer rejects `bootstrap()` or ends `monicon generate --watch` when it will be tried again (see New).

New:

- Iconify requests retry transient failures and time out, configurable with the `network` option. Loaders receive a `fetch` with the same policy.
- The config is validated: a value of the wrong type fails with `InvalidConfigError`, which says where it is (`icons.1`) and what is expected there.
- A broken SVG from any loader is skipped with a warning instead of crashing the generation.
- In watch mode, a config change cancels a generation that hasn't started writing files.
- In watch mode, a failed generation, the first included, keeps the watch and the previous icons. It is tried again on the next config change, and on its own when a request to Iconify or a loader failed (after 5s, doubling up to a minute): a dev server started offline gets its icons once the network is back, in every bundler.
- A `logger` option sends Monicon's messages somewhere other than the console; plugins and loaders receive it.
- `createIntegration()` starts Monicon once for a bundler integration. The Vite, Rollup, webpack, Rspack and esbuild packages use it, and they and Nuxt close the config watcher when their bundler shuts down.
- The CLI exits with code 1 when a generation fails without `--watch`, and in watch mode stops cleanly on Ctrl+C or SIGTERM.
- The config file can also be TypeScript as `.mts` or `.cts`, and `monicon.config` can be `.json`, `.yaml` or `.yml`, as `.moniconrc` already could.

Fixed:

- In watch mode, an edited ES module config (`monicon.config.mjs`, or `.js` in a `"type": "module"` package) is read again; on Node.js versions with require(esm), the first version stayed in use.
- In watch mode, a config change made during the first generation is applied once it ends.
- In watch mode, a saved config file is read once it is fully written. Reading it mid-save could find it empty or partial, and miss the rest of the change (seen on Linux).
- The types of `@monicon/core` and `@monicon/cli` resolve in a CommonJS TypeScript project (`"moduleResolution": "node16"`), each entry point with its own; they resolved only through a TypeScript fallback before.
- A failed build in Vite shows Monicon's error, such as the failed Iconify request, instead of "Cannot set property message".
- Every package exports its `package.json`, so tools that read `@monicon/<package>/package.json` find it. `@monicon/vite` no longer exports a `./*` pattern pointing to files the package doesn't have.
