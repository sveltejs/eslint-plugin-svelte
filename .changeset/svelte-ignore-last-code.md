---
'eslint-plugin-svelte': patch
---

fix: read the last code of a `svelte-ignore` comment if there is nothing after it, e.g. `// svelte-ignore a, b`
