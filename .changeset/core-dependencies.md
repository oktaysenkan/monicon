---
"@monicon/core": patch
---

Update chokidar to 6, cosmiconfig to 10, eta to 4, glob to 15 and `@iconify/utils` to 3. chokidar and `@iconify/utils` are ESM-only now, so they're bundled into the package, and its CommonJS build still loads without require(esm).
