---
'eslint-plugin-svelte': patch
---

fix(consistent-selector-style): treat elements in the `{:else}` of an `{#each}` block as rendered at most once, and do not suggest an ID or type selector when a partly known class or ID, a spread or `<svelte:element>` can make it select different elements
