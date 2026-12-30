---
'eslint-plugin-svelte': patch
---

fix(prefer-style-directive): keep the style the same when fixing values with comments or `!important`, and do not fix when the style has quotes, unknown parts, a spread next to it, or another part that sets the same property
