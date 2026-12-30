---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/valid-context-access'
description: 'require context functions to be called during component initialization'
---

# svelte/valid-context-access

> require context functions to be called during component initialization

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>

## :book: Rule Details

`setContext`, `getContext`, `hasContext` and `getAllContexts` must be called during component initialization. This rule reports calls of these functions that may run at another time:

- in event handlers, lifecycle functions such as `onMount`, timers and promise callbacks
- after an `await` in an async function
- in `<script module>`, outside of functions

`setContext` is also reported in the template, in `$:` statements, in `$effect` and `$derived`, in actions and attachments, and after an `await` at the top level of `<script>`. The other functions work there, so they are not reported.

If a context function is called in a helper function, the rule checks where the helper function is called in the same file.

<!--eslint-skip-->

```svelte
<script>
  /* eslint svelte/valid-context-access: "error" */
  import { getContext, setContext, onMount } from 'svelte';

  /* ✓ GOOD */
  setContext('answer', 42);

  const init = () => {
    setContext('answer', 42);
  };
  init();

  const load = async () => {
    const api = getContext('api');
    await api.load();
  };
  load();

  /* ✗ BAD */
  onMount(() => {
    setContext('answer', 42);
  });

  const update = () => {
    setContext('answer', 42);
  };

  const loadLate = async () => {
    await Promise.resolve();
    getContext('api');
  };
</script>

<button onclick={() => update()}>Update</button>
```

This rule only checks `.svelte` files. It does not know when functions from other files call their callbacks, and it assumes that they call them immediately.

## :wrench: Options

Nothing.

## :books: Further Reading

- [Svelte - Context](https://svelte.dev/docs/svelte/context)
- [Svelte - Reference > `setContext`](https://svelte.dev/docs/svelte/svelte#setContext)
- [Svelte - Reference > `getContext`](https://svelte.dev/docs/svelte/svelte#getContext)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/valid-context-access.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/valid-context-access.ts)
