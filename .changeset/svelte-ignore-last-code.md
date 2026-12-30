---
'eslint-plugin-svelte': patch
---

fix: read the last code of a `svelte-ignore` comment that ends right after it (e.g. `// svelte-ignore non_reactive_update, export_let_unused`)
