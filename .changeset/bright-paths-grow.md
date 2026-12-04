---
"@monicon/core": minor
"@monicon/cli": minor
---

Add `getIconFilePath` to `@monicon/core/plugins`. It returns the file path the built-in plugins use for an icon (`mdi:home` → `mdi/home`), so custom plugins don't have to build paths from `icon.name`.

Behavior changes:

- `watch` defaults to `false`. Pass `watch: true`, or run `monicon generate --watch`, to regenerate the icons when the config file changes.
- `monicon generate` only watches with `--watch`, even when the config file sets `watch: true`.
- Icons in subdirectories of a local collection keep their directories: `ui/button.svg` is generated as `local/ui/button` instead of `local/ui-button`.
