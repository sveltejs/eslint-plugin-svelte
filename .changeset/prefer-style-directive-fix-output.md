---
'eslint-plugin-svelte': patch
---

fix(prefer-style-directive): replace the whole `style` attribute in one fix, only when all its declarations can become directives without changing the style, and keep `!important` when fixing a ternary
