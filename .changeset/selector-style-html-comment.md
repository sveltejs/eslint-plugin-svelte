---
'eslint-plugin-svelte': patch
---

fix(consistent-selector-style): don't crash on a selector that can't be parsed, such as `.a <!-- x --> .b`
