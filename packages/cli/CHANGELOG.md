# @monicon/cli

## 2.1.1

### Patch Changes

- Updated dependencies [[`5fec80c`](https://github.com/oktaysenkan/monicon/commit/5fec80cbd2908234bc88a2c342ba3832b10b3939)]:
  - @monicon/core@2.1.1

## 2.1.0

### Minor Changes

- [#95](https://github.com/oktaysenkan/monicon/pull/95) [`3eccd6a`](https://github.com/oktaysenkan/monicon/commit/3eccd6a75c3c873a2c21e672901d42019055de7a) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - Add `getIconFilePath` to `@monicon/core/plugins`. It returns the file path the built-in plugins use for an icon (`mdi:home` → `mdi/home`), so custom plugins don't have to build paths from `icon.name`.

  Behavior changes:

  - `watch` defaults to `false`. Pass `watch: true`, or run `monicon generate --watch`, to regenerate the icons when the config file changes.
  - `monicon generate` only watches with `--watch`, even when the config file sets `watch: true`.
  - Icons in subdirectories of a local collection keep their directories: `ui/button.svg` is generated as `local/ui/button` instead of `local/ui-button`.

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

## 2.0.8

### Patch Changes

- [`8623e16`](https://github.com/oktaysenkan/monicon/commit/8623e16e28e6a562d7a9179e4f45eedc05f0d3bf) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - update vite peer dependencies version

- Updated dependencies [[`8623e16`](https://github.com/oktaysenkan/monicon/commit/8623e16e28e6a562d7a9179e4f45eedc05f0d3bf)]:
  - @monicon/core@2.0.8

## 2.0.7

### Patch Changes

- [`450efa2`](https://github.com/oktaysenkan/monicon/commit/450efa221f0f33b56816d7f4c4296d637f210bc2) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - feat: use only needed loaders

- Updated dependencies [[`450efa2`](https://github.com/oktaysenkan/monicon/commit/450efa221f0f33b56816d7f4c4296d637f210bc2)]:
  - @monicon/core@2.0.7

## 2.0.6

### Patch Changes

- [#89](https://github.com/oktaysenkan/monicon/pull/89) [`b07677a`](https://github.com/oktaysenkan/monicon/commit/b07677a0f8ae704a439e34c0e9a824edeff328d6) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - feat: set default watch false for cli

- Updated dependencies [[`b07677a`](https://github.com/oktaysenkan/monicon/commit/b07677a0f8ae704a439e34c0e9a824edeff328d6)]:
  - @monicon/core@2.0.6

## 2.0.5

### Patch Changes

- [#87](https://github.com/oktaysenkan/monicon/pull/87) [`a68704f`](https://github.com/oktaysenkan/monicon/commit/a68704f9fdcb9e7de679779df61a9cfe4ffb97e9) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - feat: change component name generation algorithm

- Updated dependencies [[`a68704f`](https://github.com/oktaysenkan/monicon/commit/a68704f9fdcb9e7de679779df61a9cfe4ffb97e9)]:
  - @monicon/core@2.0.5

## 2.0.4

### Patch Changes

- [`9a5487c`](https://github.com/oktaysenkan/monicon/commit/9a5487c3b4babbc005de3aeeb25767c9aab613f5) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - fix: sanitize component names

- Updated dependencies [[`9a5487c`](https://github.com/oktaysenkan/monicon/commit/9a5487c3b4babbc005de3aeeb25767c9aab613f5)]:
  - @monicon/core@2.0.4

## 2.0.3

### Patch Changes

- [#84](https://github.com/oktaysenkan/monicon/pull/84) [`313dde7`](https://github.com/oktaysenkan/monicon/commit/313dde7a8425df79e0d42d6cbf40883d5e56da5b) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - chore: update cosmoconfig

- Updated dependencies [[`313dde7`](https://github.com/oktaysenkan/monicon/commit/313dde7a8425df79e0d42d6cbf40883d5e56da5b)]:
  - @monicon/core@2.0.3

## 2.0.2

### Patch Changes

- [#82](https://github.com/oktaysenkan/monicon/pull/82) [`6bff168`](https://github.com/oktaysenkan/monicon/commit/6bff1681f957d236f87330e276dfba3ecd88bd9e) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - refactor: add typescript config package as dev dep

- Updated dependencies [[`6bff168`](https://github.com/oktaysenkan/monicon/commit/6bff1681f957d236f87330e276dfba3ecd88bd9e)]:
  - @monicon/core@2.0.2

## 2.0.1

### Patch Changes

- [#80](https://github.com/oktaysenkan/monicon/pull/80) [`6b083a5`](https://github.com/oktaysenkan/monicon/commit/6b083a55396c8269c831155efe0d4c427b0a8a1d) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - fix: resolve npx executable issue

- Updated dependencies [[`6b083a5`](https://github.com/oktaysenkan/monicon/commit/6b083a55396c8269c831155efe0d4c427b0a8a1d)]:
  - @monicon/core@2.0.1
  - @monicon/typescript-config@2.0.1

## 2.0.0

### Major Changes

- [#70](https://github.com/oktaysenkan/monicon/pull/70) [`ceeca33`](https://github.com/oktaysenkan/monicon/commit/ceeca334f2ad005206a2e7ce4b9276dcd23dbe35) Thanks [@oktaysenkan](https://github.com/oktaysenkan)! - introduce generic plugin system for creating custom icon transformations and output formats. This powerful new plugin allows unlimited extensibility - generate icons in any format beyond the built-in framework plugins by controlling file paths, names, extensions, and content generation.

### Patch Changes

- Updated dependencies [[`ceeca33`](https://github.com/oktaysenkan/monicon/commit/ceeca334f2ad005206a2e7ce4b9276dcd23dbe35)]:
  - @monicon/core@2.0.0
  - @monicon/typescript-config@2.0.0
