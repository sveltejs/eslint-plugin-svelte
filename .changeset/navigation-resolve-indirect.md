---
'eslint-plugin-svelte': patch
---

fix(no-navigation-without-resolve): allow `resolve()` and `asset()` called through a namespace import, a constant alias (`const r = resolve`) or a name destructured from the namespace (`const { resolve: r } = paths`), and report them through a variable that can also hold another value
