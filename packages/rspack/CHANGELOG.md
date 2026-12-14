# @monicon/rspack

## 3.0.0

### Major Changes

- [#99](https://github.com/oktaysenkan/monicon/pull/99) [`08a17aa`](https://github.com/oktaysenkan/monicon/commit/08a17aa6bd096b3b56466c0603eeff955268e106) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - Monicon 3.0 rewrites the engine. Your config, plugins and loaders keep working; see the 3.0 migration guide.

  Breaking changes:

  - Every package needs Node.js 22.19 or later.
  - The undocumented `@monicon/core/utils` entry point is removed. Use `bootstrap({ configFile: "required" })` to require a config file; `getComponentName` is now exported from `@monicon/core/plugins`.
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

### Patch Changes

- [#99](https://github.com/oktaysenkan/monicon/pull/99) [`c72397d`](https://github.com/oktaysenkan/monicon/commit/c72397d2a52bcacdfcef99e1d9147ee54851b686) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - Update dependencies, and build the type declarations with TypeScript 6.
- Updated dependencies [[`7783cf9`](https://github.com/oktaysenkan/monicon/commit/7783cf9caed1f2d8f46489e52ad0723252d6a097), [`72fc2a2`](https://github.com/oktaysenkan/monicon/commit/72fc2a2b80166e9cfeaeb23dd2b6fbce8fb715b0), [`e760c21`](https://github.com/oktaysenkan/monicon/commit/e760c21b6fa044f9b85c5df46de04ad5459c0bd5), [`e870e3b`](https://github.com/oktaysenkan/monicon/commit/e870e3b146249b61a43756656b9daba8ec7aecfa), [`c72397d`](https://github.com/oktaysenkan/monicon/commit/c72397d2a52bcacdfcef99e1d9147ee54851b686), [`08a17aa`](https://github.com/oktaysenkan/monicon/commit/08a17aa6bd096b3b56466c0603eeff955268e106)]:
  - @monicon/core@3.0.0
  - @monicon/webpack@3.0.0

## 2.1.1

### Patch Changes

- Updated dependencies [[`5fec80c`](https://github.com/oktaysenkan/monicon/commit/5fec80cbd2908234bc88a2c342ba3832b10b3939)]:
  - @monicon/core@2.1.1
  - @monicon/webpack@2.1.1

## 2.1.0

### Patch Changes

- [#95](https://github.com/oktaysenkan/monicon/pull/95) [`8aeb6e4`](https://github.com/oktaysenkan/monicon/commit/8aeb6e4e7c257a040c4baaeb503636b1756b064c) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - Fix icon generation bugs found in a review:

  - Resolve Iconify aliases, `left`/`top` offsets, rotations and flips with `@iconify/utils`. Requested aliases such as `mdi:arrow-down-drop` and `logos:apache` are generated under their own name, and `collections` include every alias (#73).
  - Reuse one DOM parser for all icons, so large collections no longer take gigabytes of memory (#94).
  - Warn about unknown collections and icons instead of crashing, and report HTTP errors with their status.
  - Keep the root attributes (`fill`, `stroke`, ...) and the full viewBox of SVGs from loaders.
  - Keep nested directories of local collections (`ui/button.svg` → `local/ui/button`), as documented, and support Windows paths and directories with glob characters.
  - `watch` now defaults to `false`, as documented. Config errors and failed regenerations in watch mode are logged instead of crashing the dev server, and options passed to `bootstrap()` are kept after a config change.
  - Generation runs that overlap in one process (Next.js starts one per compiler) no longer race on the output directory.
  - Plugins with the same name are no longer dropped, and the generic plugin skips icons without content instead of failing.
  - `.mjs` and ESM `.js` config files load on Node.js versions without `require(esm)`.
  - Vue: fix the `template: "js"` output and SVGs with `<style>` elements.
  - Svelte: no longer corrupt styles or skip SVGs with CSS, add a `runes` option for Svelte 5 runes mode, and fix the default output path.
  - Qwik, React and React Native: support SVGs with CSS, braces in text, and empty icons.
  - webpack/rspack: wait for icon generation before compiling.
  - esbuild: generate once per build instead of on every rebuild, and don't keep one-shot builds running.
  - Metro: report generation errors instead of crashing Metro, and respect `watch` from the config file.
  - Vite: keep options per plugin instance and stop overriding `server.fs.allow`.
  - CLI: load the config once and only watch with `--watch`.
  - Accept esbuild >= 0.17 and Vite 8 as peer dependencies.

- Updated dependencies [[`3eccd6a`](https://github.com/oktaysenkan/monicon/commit/3eccd6a75c3c873a2c21e672901d42019055de7a), [`8aeb6e4`](https://github.com/oktaysenkan/monicon/commit/8aeb6e4e7c257a040c4baaeb503636b1756b064c)]:
  - @monicon/core@2.1.0
  - @monicon/webpack@2.1.0

## 2.0.8

### Patch Changes

- [`8623e16`](https://github.com/oktaysenkan/monicon/commit/8623e16e28e6a562d7a9179e4f45eedc05f0d3bf) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - update vite peer dependencies version

- Updated dependencies [[`8623e16`](https://github.com/oktaysenkan/monicon/commit/8623e16e28e6a562d7a9179e4f45eedc05f0d3bf)]:
  - @monicon/core@2.0.8
  - @monicon/webpack@2.0.8

## 2.0.7

### Patch Changes

- [`450efa2`](https://github.com/oktaysenkan/monicon/commit/450efa221f0f33b56816d7f4c4296d637f210bc2) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - feat: use only needed loaders

- Updated dependencies [[`450efa2`](https://github.com/oktaysenkan/monicon/commit/450efa221f0f33b56816d7f4c4296d637f210bc2)]:
  - @monicon/core@2.0.7
  - @monicon/webpack@2.0.7

## 2.0.6

### Patch Changes

- [#89](https://github.com/oktaysenkan/monicon/pull/89) [`b07677a`](https://github.com/oktaysenkan/monicon/commit/b07677a0f8ae704a439e34c0e9a824edeff328d6) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - feat: set default watch false for cli

- Updated dependencies [[`b07677a`](https://github.com/oktaysenkan/monicon/commit/b07677a0f8ae704a439e34c0e9a824edeff328d6)]:
  - @monicon/core@2.0.6
  - @monicon/webpack@2.0.6

## 2.0.5

### Patch Changes

- [#87](https://github.com/oktaysenkan/monicon/pull/87) [`a68704f`](https://github.com/oktaysenkan/monicon/commit/a68704f9fdcb9e7de679779df61a9cfe4ffb97e9) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - feat: change component name generation algorithm

- Updated dependencies [[`a68704f`](https://github.com/oktaysenkan/monicon/commit/a68704f9fdcb9e7de679779df61a9cfe4ffb97e9)]:
  - @monicon/core@2.0.5
  - @monicon/webpack@2.0.5

## 2.0.4

### Patch Changes

- [`9a5487c`](https://github.com/oktaysenkan/monicon/commit/9a5487c3b4babbc005de3aeeb25767c9aab613f5) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - fix: sanitize component names

- Updated dependencies [[`9a5487c`](https://github.com/oktaysenkan/monicon/commit/9a5487c3b4babbc005de3aeeb25767c9aab613f5)]:
  - @monicon/core@2.0.4
  - @monicon/webpack@2.0.4

## 2.0.3

### Patch Changes

- [#84](https://github.com/oktaysenkan/monicon/pull/84) [`313dde7`](https://github.com/oktaysenkan/monicon/commit/313dde7a8425df79e0d42d6cbf40883d5e56da5b) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - chore: update cosmoconfig

- Updated dependencies [[`313dde7`](https://github.com/oktaysenkan/monicon/commit/313dde7a8425df79e0d42d6cbf40883d5e56da5b)]:
  - @monicon/core@2.0.3
  - @monicon/webpack@2.0.3

## 2.0.2

### Patch Changes

- [#82](https://github.com/oktaysenkan/monicon/pull/82) [`6bff168`](https://github.com/oktaysenkan/monicon/commit/6bff1681f957d236f87330e276dfba3ecd88bd9e) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - refactor: add typescript config package as dev dep

- Updated dependencies [[`6bff168`](https://github.com/oktaysenkan/monicon/commit/6bff1681f957d236f87330e276dfba3ecd88bd9e)]:
  - @monicon/core@2.0.2
  - @monicon/webpack@2.0.2

## 2.0.1

### Patch Changes

- [#80](https://github.com/oktaysenkan/monicon/pull/80) [`6b083a5`](https://github.com/oktaysenkan/monicon/commit/6b083a55396c8269c831155efe0d4c427b0a8a1d) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - fix: resolve npx executable issue

- Updated dependencies [[`6b083a5`](https://github.com/oktaysenkan/monicon/commit/6b083a55396c8269c831155efe0d4c427b0a8a1d)]:
  - @monicon/core@2.0.1
  - @monicon/webpack@2.0.1

## 2.0.0

### Major Changes

- [#70](https://github.com/oktaysenkan/monicon/pull/70) [`ceeca33`](https://github.com/oktaysenkan/monicon/commit/ceeca334f2ad005206a2e7ce4b9276dcd23dbe35) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - introduce generic plugin system for creating custom icon transformations and output formats. This powerful new plugin allows unlimited extensibility - generate icons in any format beyond the built-in framework plugins by controlling file paths, names, extensions, and content generation.

### Patch Changes

- Updated dependencies [[`ceeca33`](https://github.com/oktaysenkan/monicon/commit/ceeca334f2ad005206a2e7ce4b9276dcd23dbe35)]:
  - @monicon/webpack@2.0.0
  - @monicon/core@2.0.0

## 1.2.2

### Patch Changes

- [#68](https://github.com/oktaysenkan/monicon/pull/68) [`1902f22`](https://github.com/oktaysenkan/monicon/commit/1902f229ac19e3b74aebfddb2e2fe73ae78d2834) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - fix(react): resolve kebab-case html attributes warning

- Updated dependencies [[`1902f22`](https://github.com/oktaysenkan/monicon/commit/1902f229ac19e3b74aebfddb2e2fe73ae78d2834)]:
  - @monicon/core@1.2.2
  - @monicon/webpack@1.2.2

## 1.2.1

### Patch Changes

- [#64](https://github.com/oktaysenkan/monicon/pull/64) [`400aad8`](https://github.com/oktaysenkan/monicon/commit/400aad80bad14d7fd4901a747dd34eedd65afc1c) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - fix: update peer dependencies

- Updated dependencies [[`400aad8`](https://github.com/oktaysenkan/monicon/commit/400aad80bad14d7fd4901a747dd34eedd65afc1c)]:
  - @monicon/webpack@1.2.1
  - @monicon/core@1.2.1

## 1.2.0

### Minor Changes

- [#62](https://github.com/oktaysenkan/monicon/pull/62) [`6a3a299`](https://github.com/oktaysenkan/monicon/commit/6a3a299398311653e7c9f7765572c1bbaf494c45) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - implement type generation

### Patch Changes

- Updated dependencies [[`6a3a299`](https://github.com/oktaysenkan/monicon/commit/6a3a299398311653e7c9f7765572c1bbaf494c45)]:
  - @monicon/core@1.2.0
  - @monicon/webpack@1.2.0

## 1.1.1

### Patch Changes

- [#59](https://github.com/oktaysenkan/monicon/pull/59) [`165e338`](https://github.com/oktaysenkan/monicon/commit/165e338e4c53088bebf2e08f49816fbec2161e81) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - fix: change auto-generated icons folder path

- Updated dependencies [[`165e338`](https://github.com/oktaysenkan/monicon/commit/165e338e4c53088bebf2e08f49816fbec2161e81)]:
  - @monicon/webpack@1.1.1
  - @monicon/core@1.1.1

## 1.1.1-next.0

### Patch Changes

- fix: change auto-generated icons folder path

- Updated dependencies []:
  - @monicon/webpack@1.1.1-next.0
  - @monicon/core@1.1.1-next.0

## 1.1.0

### Minor Changes

- [#56](https://github.com/oktaysenkan/monicon/pull/56) [`82fb3b0`](https://github.com/oktaysenkan/monicon/commit/82fb3b09cbfa74cce0d59ea7999bc87936059de3) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - feat(svelte): add svelte 5 support (#55)

### Patch Changes

- Updated dependencies [[`82fb3b0`](https://github.com/oktaysenkan/monicon/commit/82fb3b09cbfa74cce0d59ea7999bc87936059de3)]:
  - @monicon/core@1.1.0
  - @monicon/webpack@1.1.0

## 1.0.0

### Major Changes

- [#52](https://github.com/oktaysenkan/monicon/pull/52) [`05ae5f5`](https://github.com/oktaysenkan/monicon/commit/05ae5f59e76be1b91bcba22b62e2b928d179c217) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - stable release

### Patch Changes

- Updated dependencies [[`05ae5f5`](https://github.com/oktaysenkan/monicon/commit/05ae5f59e76be1b91bcba22b62e2b928d179c217)]:
  - @monicon/core@1.0.0
  - @monicon/webpack@1.0.0

## 0.0.153

### Patch Changes

- [#49](https://github.com/oktaysenkan/monicon/pull/49) [`3d99a2a`](https://github.com/oktaysenkan/monicon/commit/3d99a2a84c01c9b6e52da955a7915791ee4c6aca) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - implement custom loaders

- Updated dependencies [[`3d99a2a`](https://github.com/oktaysenkan/monicon/commit/3d99a2a84c01c9b6e52da955a7915791ee4c6aca)]:
  - @monicon/core@0.0.153
  - @monicon/webpack@0.0.153

## 0.0.152

### Patch Changes

- [#46](https://github.com/oktaysenkan/monicon/pull/46) [`bf84d7e`](https://github.com/oktaysenkan/monicon/commit/bf84d7edc2b9d4d197875437c663eae6f800e2c4) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - load icons synchronously

- Updated dependencies [[`bf84d7e`](https://github.com/oktaysenkan/monicon/commit/bf84d7edc2b9d4d197875437c663eae6f800e2c4)]:
  - @monicon/core@0.0.152
  - @monicon/webpack@0.0.152

## 0.0.151

### Patch Changes

- [#44](https://github.com/oktaysenkan/monicon/pull/44) [`da4bd96`](https://github.com/oktaysenkan/monicon/commit/da4bd969ed3af993d4d01ffb69cbad86cf32184f) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - update react peer dependencies

- Updated dependencies [[`da4bd96`](https://github.com/oktaysenkan/monicon/commit/da4bd969ed3af993d4d01ffb69cbad86cf32184f)]:
  - @monicon/core@0.0.151
  - @monicon/webpack@0.0.151

## 0.0.150

### Patch Changes

- [#42](https://github.com/oktaysenkan/monicon/pull/42) [`7fcefdc`](https://github.com/oktaysenkan/monicon/commit/7fcefdcab57a20b7eb8464525aecea156705f97d) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - Qwik support added

- Updated dependencies [[`7fcefdc`](https://github.com/oktaysenkan/monicon/commit/7fcefdcab57a20b7eb8464525aecea156705f97d)]:
  - @monicon/core@0.0.150
  - @monicon/webpack@0.0.150

## 0.0.149

### Patch Changes

- [`a096797`](https://github.com/oktaysenkan/monicon/commit/a0967972bbbb57d9ac701822fcb6e8947d7aed19) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - add support for loading collections

- Updated dependencies [[`a096797`](https://github.com/oktaysenkan/monicon/commit/a0967972bbbb57d9ac701822fcb6e8947d7aed19)]:
  - @monicon/core@0.0.149
  - @monicon/webpack@0.0.149

## 0.0.148

### Patch Changes

- [`a3353b6`](https://github.com/oktaysenkan/monicon/commit/a3353b6239937c6523bc621b25a6c75a63ab7cb3) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - use require instead of await import

- Updated dependencies [[`a3353b6`](https://github.com/oktaysenkan/monicon/commit/a3353b6239937c6523bc621b25a6c75a63ab7cb3)]:
  - @monicon/core@0.0.148
  - @monicon/webpack@0.0.148

## 0.0.147

### Patch Changes

- [`489830b`](https://github.com/oktaysenkan/monicon/commit/489830bc4f352a620f8f54ce863c2f6d8e7f075c) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - remove mjs output

- Updated dependencies [[`489830b`](https://github.com/oktaysenkan/monicon/commit/489830bc4f352a620f8f54ce863c2f6d8e7f075c)]:
  - @monicon/core@0.0.147
  - @monicon/webpack@0.0.147

## 0.0.146

### Patch Changes

- [#37](https://github.com/oktaysenkan/monicon/pull/37) [`4f61546`](https://github.com/oktaysenkan/monicon/commit/4f61546635416f54cd85c2c042f7b44e119d14c4) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - use await import

- Updated dependencies [[`4f61546`](https://github.com/oktaysenkan/monicon/commit/4f61546635416f54cd85c2c042f7b44e119d14c4)]:
  - @monicon/core@0.0.146
  - @monicon/webpack@0.0.146

## 0.0.145

### Patch Changes

- [#35](https://github.com/oktaysenkan/monicon/pull/35) [`54ee3ff`](https://github.com/oktaysenkan/monicon/commit/54ee3ffd51df589a4d2131029a55847ed15d8f9a) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - resolve navigator.product issue

- Updated dependencies [[`54ee3ff`](https://github.com/oktaysenkan/monicon/commit/54ee3ffd51df589a4d2131029a55847ed15d8f9a)]:
  - @monicon/core@0.0.145
  - @monicon/webpack@0.0.145

## 0.0.144

### Patch Changes

- [`0819e8d`](https://github.com/oktaysenkan/monicon/commit/0819e8d7d31485fed596e985b7dce330f82296f2) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - revert config file feature

- Updated dependencies [[`0819e8d`](https://github.com/oktaysenkan/monicon/commit/0819e8d7d31485fed596e985b7dce330f82296f2)]:
  - @monicon/webpack@0.0.144
  - @monicon/core@0.0.144

## 0.0.140

### Patch Changes

- remove unused deps
- Updated dependencies
  - @monicon/core@0.0.140
  - @monicon/webpack@0.0.140

## 0.0.139

### Patch Changes

- change import path of stringToIcon
- Updated dependencies
  - @monicon/core@0.0.139
  - @monicon/webpack@0.0.139

## 0.0.138

### Patch Changes

- remove side effects
- Updated dependencies
  - @monicon/core@0.0.138
  - @monicon/webpack@0.0.138

## 0.0.137

### Patch Changes

- implement strokeWidth support
- Updated dependencies
  - @monicon/core@0.0.137
  - @monicon/webpack@0.0.137

## 0.0.136

### Patch Changes

- remove importIcons functions
- Updated dependencies
  - @monicon/core@0.0.136
  - @monicon/webpack@0.0.136

## 0.0.135

### Patch Changes

- fix import path
- Updated dependencies
  - @monicon/core@0.0.135
  - @monicon/webpack@0.0.135

## 0.0.134

### Patch Changes

- remove prop drilling
- Updated dependencies
  - @monicon/core@0.0.134
  - @monicon/webpack@0.0.134

## 0.0.133

### Patch Changes

- fix color issue
- Updated dependencies
  - @monicon/core@0.0.133
  - @monicon/webpack@0.0.133

## 0.0.132

### Patch Changes

- implement prop drilling
- Updated dependencies
  - @monicon/core@0.0.132
  - @monicon/webpack@0.0.132

## 0.0.131

### Patch Changes

- update readme
- Updated dependencies
  - @monicon/core@0.0.131
  - @monicon/webpack@0.0.131

## 0.0.130

### Patch Changes

- add postinstall script
- Updated dependencies
  - @monicon/webpack@0.0.130
  - @monicon/core@0.0.130

## 0.0.129

### Patch Changes

- change resolve name as @monicon/runtime
- Updated dependencies
  - @monicon/webpack@0.0.129
  - @monicon/core@0.0.129

## 0.0.128

### Patch Changes

- change import path
- Updated dependencies
  - @monicon/webpack@0.0.128
  - @monicon/core@0.0.128

## 0.0.127

### Patch Changes

- change placeholder package name as icon-runtime
- Updated dependencies
  - @monicon/webpack@0.0.127
  - @monicon/core@0.0.127

## 0.0.126

### Patch Changes

- change placeholder package name as monicon-runtime
- Updated dependencies
  - @monicon/webpack@0.0.126
  - @monicon/core@0.0.126

## 0.0.125

### Patch Changes

- add placeholder variable back
- Updated dependencies
  - @monicon/webpack@0.0.125
  - @monicon/core@0.0.125

## 0.0.124

### Patch Changes

- add docs website
- Updated dependencies
  - @monicon/webpack@0.0.124
  - @monicon/core@0.0.124

## 0.0.123

### Patch Changes

- change package name
- Updated dependencies
  - @monicon/webpack@0.0.123
  - @monicon/core@0.0.123
