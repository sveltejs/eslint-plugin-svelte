---
'eslint-plugin-svelte': patch
---

fix(no-unused-class-name): don't crash on a selector that can't be parsed, such as `.a <!-- x --> .b`
