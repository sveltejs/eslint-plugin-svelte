---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/prefer-create-context'
description: 'require `createContext` instead of `setContext` and `getContext`'
---

# svelte/prefer-create-context

> require `createContext` instead of `setContext` and `getContext`

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>

## :book: Rule Details

This rule reports calls of `setContext` and `getContext`. [`createContext`](https://svelte.dev/docs/svelte/context) is type-safe and does not need a key. It was added in Svelte 5.40, so the rule does nothing in older versions.

<!--eslint-skip-->

```svelte
<script>
  /* eslint svelte/prefer-create-context: "error" */
  import { createContext, getContext, setContext } from 'svelte';

  // ✓ GOOD
  const [getUser, setUser] = createContext();
  setUser({ name: 'Svelte' });

  // ✗ BAD
  setContext('user', { name: 'Svelte' });
  const user = getContext('user');
</script>
```

In an app, call `createContext` in a separate file and export both functions, so that the parent and the child can import them.

Check these when you replace `getContext`:

- The function from `createContext` throws an error if no parent has set the context. `getContext` returns `undefined`, so it is easier to use for an optional context.
- If a library sets the context with its own key, or if you only know the key at runtime, you still need `getContext`. Disable the rule for that line.

`hasContext` and `getAllContexts` are not reported.

## :wrench: Options

Nothing.

## :books: Further Reading

- [Svelte - Context](https://svelte.dev/docs/svelte/context)
- [Svelte - Best practices > Context](https://svelte.dev/docs/svelte/best-practices#Context)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/prefer-create-context.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/prefer-create-context.ts)
