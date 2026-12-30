---
'eslint-plugin-svelte': patch
---

fix(prefer-style-directive): do not autofix an element when a property can overlap another one (e.g. `margin` and `margin-top`) and the fix can change the style
