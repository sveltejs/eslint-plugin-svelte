---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/no-async-race-in-effect'
description: 'disallow setting state after an `await` in `$effect` if an older run can overwrite the result of a newer one'
---

# svelte/no-async-race-in-effect

> disallow setting state after an `await` in `$effect` if an older run can overwrite the result of a newer one

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>

## :book: Rule Details

This rule reports effects that load something and then put the result in state, without handling a second run that starts in the meantime. If the first request takes longer than the second one, its older result overwrites the newer one, and the user sees the wrong data.

<!--eslint-skip-->

```svelte
<script>
  /* eslint svelte/no-async-race-in-effect: "error" */
  import { getAbortSignal } from 'svelte';

  let { id } = $props();
  let user = $state();

  // ✓ GOOD
  $effect(() => {
    fetch(`/users/${id}`, { signal: getAbortSignal() })
      .then((response) => response.json())
      .then((json) => {
        user = json;
      });
  });

  // ✓ GOOD
  $effect(() => {
    let cancelled = false;
    loadUser(id).then((result) => {
      if (!cancelled) user = result;
    });
    return () => {
      cancelled = true;
    };
  });

  // ✗ BAD
  $effect(() => {
    loadUser(id).then((result) => {
      user = result;
    });
  });
</script>
```

The rule follows functions of the same file that the effect calls, such as `async function load() { user = await loadUser(id); }`.

To avoid false reports, an effect is not reported in these cases:

- It calls `getAbortSignal()`, or the `abort()` method of an `AbortController`. The signal of `getAbortSignal()` is aborted when the effect runs again.
- It returns a teardown function.
- There is a check before the assignment, such as `if (id !== currentId) return;`. A check of the result itself, such as `if (!response.ok) return;`, is not enough.
- It does not read any state or props before it waits, so it does not run again.
- It does not start a second request, because of a check of a variable that it sets, such as `if (isLoading) return; isLoading = true;`.
- The assigned value does not come from a promise, or it comes from a dynamic `import()`.
- The result is stored by key, such as `users[id] = result`.

The rule only looks for these patterns. It does not test whether they work.

## :wrench: Options

Nothing.

## :couple: Related Rules

- [svelte/infinite-reactive-loop](./infinite-reactive-loop.md)
- [require-atomic-updates](https://eslint.org/docs/latest/rules/require-atomic-updates)

## :books: Further Reading

- [Svelte - getAbortSignal](https://svelte.dev/docs/svelte/svelte#getAbortSignal)
- [Svelte - $effect](https://svelte.dev/docs/svelte/$effect)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/no-async-race-in-effect.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/no-async-race-in-effect.ts)
