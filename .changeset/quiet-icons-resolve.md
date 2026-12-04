---
"@monicon/core": patch
"@monicon/cli": patch
"@monicon/esbuild": patch
"@monicon/metro": patch
"@monicon/vite": patch
"@monicon/webpack": patch
"@monicon/rspack": patch
---

Fix icon generation bugs found in a review:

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
