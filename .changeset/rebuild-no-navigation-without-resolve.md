---
'eslint-plugin-svelte': minor
---

feat(no-navigation-without-resolve): report only URLs that are known to skip `resolve()`, and calls of functions that are `resolve()` or `asset()` only in some cases. Values that the rule cannot verify are reported only with the new `strict` option
