---
"@monicon/core": patch
---

Load `monicon.config.ts` with jiti instead of cosmiconfig's TypeScript loader. cosmiconfig compiled the config to a temporary `monicon.config.cjs` and deleted it after loading, which made webpack's persistent cache fail (`Caching failed for pack: ENOENT ... monicon.config.cjs`) in Next.js and other webpack builds. TypeScript configs also no longer need `typescript` to be installed.
