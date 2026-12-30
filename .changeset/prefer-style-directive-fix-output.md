---
'eslint-plugin-svelte': patch
---

fix(prefer-style-directive): do not autofix an element when a part of its style can't become a directive without changing the style, and keep `!important` when fixing a ternary
