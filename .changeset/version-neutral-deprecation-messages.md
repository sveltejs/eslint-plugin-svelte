---
'eslint-plugin-svelte': patch
---

fix(no-class-directive, prefer-attachments): stop calling `class:` directives and actions deprecated in report messages, because the rules also run on Svelte versions before 5.62 where they are not deprecated
