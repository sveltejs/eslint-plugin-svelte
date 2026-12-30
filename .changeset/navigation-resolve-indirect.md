---
'eslint-plugin-svelte': patch
---

fix(no-navigation-without-resolve): allow `resolve()` and `asset()` called through a namespace import, a constant alias or a destructured name, and report them through a variable that can also hold another value
