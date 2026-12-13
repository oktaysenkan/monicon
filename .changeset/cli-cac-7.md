---
"@monicon/cli": patch
---

Update cac to 7, bundled into the CLI. An argument no command takes, as in `monicon generate mdi:home`, now exits with code 1 and says so, where it was ignored.
