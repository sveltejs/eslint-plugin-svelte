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

`setContext`, `getContext`, `hasContext` and `getAllContexts` must be called during component initialization. This rule reports calls of these functions in places that never run during initialization:

- after an `await` that is always executed before the call
- in event handlers of elements, e.g. `onclick={...}` and `on:click={...}`
- in callbacks of `onMount`, `afterUpdate` and `onDestroy`, and for `setContext` also of `$effect`
- in the cleanup function that a callback of `onMount`, `$effect` or `$effect.pre` returns
- in callbacks of timers, `queueMicrotask`, `requestAnimationFrame`, `requestIdleCallback`, `addEventListener`, `on` of `svelte/events`, and `then`, `catch` and `finally` of promises
- at the top level of `<script module>`

It checks functions that are written directly in these places, and functions of the same file that are used there by their name, also with `call`, `apply` and `bind`.

After a top-level `await`, only `setContext` is reported in the next statements, because Svelte restores the component for the other functions.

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

### Limitations

This rule only reports calls that certainly run after initialization, or before it in `<script module>`. It ignores everything else, even if it can fail:

- Functions in objects, arrays, classes and stores, functions that another function returns, and functions in variables that are assigned again.
- Functions that are passed to other functions than the ones above. Only `untrack`, `flushSync`, `new Promise`, `Array.from` and the methods of arrays, such as `forEach`, are known to call the callback immediately.
- An `await` that is not always executed before the call, such as in an `if` without `else`. The rule also misses an `await` that only a condition makes certain, such as `if (!(enabled && (await check()))) return;`.
- An `await` in `try`, for calls in its `catch` and `finally`, because an error can come before the `await`. An `await` in `finally`, for calls after a `break` or `continue` that leaves the `try`.
- A top-level `await` in the same statement as the call, such as `setContext('user', await load())`, and an `await` in the same destructuring assignment.
- Default values of parameters.
- Props and events of components, props of `<slot>`, and event handlers with a spread attribute after them.
- Bindings, actions, attachments, transitions and animations.
- `setContext` in the template, in `$:`, `$derived`, `$effect.pre` and `beforeUpdate`, and in the default values of `$props`. It works there during initialization, unless the compiler option `experimental.async` is set.
- Calls in `$derived(...)` and in the template, also after an `await`. Svelte restores the component after some of these `await`s, but not after others, such as in `$derived(getContext(await key))`.
- Imported functions in a variable that can have another value, such as `(read = getContext) => read('theme')`.
- Other names of global functions, such as `const later = setTimeout`, and context functions that are passed as a callback, such as `promise.then(getContext)`.

The rule assumes that methods named `then`, `catch`, `finally` and `addEventListener`, and the names of array methods, belong to promises, event targets and arrays, unless the object is created in the same file from an object literal or a class.

## :wrench: Options

Nothing.

## :books: Further Reading

- [Svelte - Context](https://svelte.dev/docs/svelte/context)
- [Svelte - Reference > `setContext`](https://svelte.dev/docs/svelte/svelte#setContext)
- [Svelte - Reference > `getContext`](https://svelte.dev/docs/svelte/svelte#getContext)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/valid-context-access.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/valid-context-access.ts)
