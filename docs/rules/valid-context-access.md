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
- in cleanup functions, e.g. the function that `onMount` or `$effect` returns
- in the setter of a function binding, and in the getter of `bind:value` on elements and `bind:this`
- after an `await` in an async function
- in `<script module>`, outside of functions

`setContext` is also reported in the template, in `$:` statements, in `$effect` and `$derived`, in actions and attachments, and after an `await` at the top level of `<script>`. The other functions work there, so they are not reported.

If a context function is called in a helper function, the rule checks where the helper function is called in the same file. It follows the function through variables, objects, arrays, classes, default values, return values, and arguments of other functions in the file.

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

This rule only checks `.svelte` files, and only reports calls that it can follow in the same file. It does not report the following cases:

- Functions from other files. The rule assumes that they call their callbacks immediately.
- Functions that are passed to a component, unless the name of the prop starts with `on`, or to a transition, an animation or an action.
- Variables and properties that are assigned more than once, because it is unknown which function they have.
- Properties that are only known at runtime, such as `handlers[name]`, and functions that are read from an array by its methods, such as `handlers.map((fn) => fn())`.
- Methods that are called with `this`, methods of a parent class, getters, setters and generators.
- Functions that a promise or an async function returns.
- Context functions that are passed as a callback, such as `promise.then(getContext)`.
- Functions that are created by `createContext`.

## :wrench: Options

Nothing.

## :books: Further Reading

- [Svelte - Context](https://svelte.dev/docs/svelte/context)
- [Svelte - Reference > `setContext`](https://svelte.dev/docs/svelte/svelte#setContext)
- [Svelte - Reference > `getContext`](https://svelte.dev/docs/svelte/svelte#getContext)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/valid-context-access.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/valid-context-access.ts)
