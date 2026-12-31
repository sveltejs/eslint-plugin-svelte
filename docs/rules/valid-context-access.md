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
- in the setter of a function binding, in the getter of `bind:this` and of `bind:value` on `<input>` and `<textarea>`, and in the target of other bindings, e.g. `bind:value={fields[getContext('name')]}`
- after an `await` in an async function, or in the same statement at the top level of `<script>`
- after an `await` that is the last operand in `$derived` or in the template, e.g. `$derived(getContext(await key))`. Svelte restores the component after other `await`s there, e.g. in `$derived((await user) ?? getContext('user'))`
- in the parameters of `out:`, `transition:` and `animate:` in Svelte 5, and in the functions of these directives
- in callbacks that Svelte calls when a store or a subscriber stops, e.g. the function that the callback of `readable` returns
- in `<script module>`, outside of functions

`setContext` is also reported in the template, in `$:` statements, in `$effect` and `$derived`, in the default values of `$props`, in actions and attachments, and in the statements after an `await` at the top level of `<script>`. The other functions work there, so they are not reported.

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

- Functions that are passed to functions from other files or packages. The rule only knows the functions of Svelte, timers, event listeners, observers, promises and arrays. It assumes that other functions call a function expression in the arguments immediately, and ignores other arguments, such as `register(callback)` and `register({ callback })`.
- Functions that are passed to a component, unless the name of the prop starts with `on`, or that are in the parameters of a transition, an animation or an action.
- Variables and properties that are assigned more than once, because it is unknown which function they have.
- Properties that are only known at runtime, such as `handlers[name]`, and elements that are read by the methods of an array, such as `handlers.map((fn) => fn())` and `handlers.filter(Boolean)`.
- Elements at a fixed index, such as `handlers[1]`, if the index depends on the length of another array that the rule does not know, or on the results of `flatMap`.
- Default values of parameters, unless the function or the class is called directly and the rule can see that the argument is missing. Functions that are called with `fn.call()`, `fn.apply()` or `fn.bind()` are not checked for this.
- Arguments after a spread array, such as `fn(...args, callback)`, if the length of the array is unknown.
- Callbacks of `derived` and `subscribe` when the value of the store changes. The rule only checks when the first subscription starts and ends.
- Expressions in the template that Svelte evaluates together with another expression that has an `await`, such as `{await user} {getContext('user')}`.
- Functions that more than 10 local functions pass to each other.
- Functions that are passed to the result of another function, such as `create()(callback)`, unless `create` always returns the same expression.
- Methods that are called with `this`, methods of a parent class, getters, setters and generators.
- Functions that a promise or an async function returns.
- Code in an outer `catch` that only runs after an `await` because a function call in an inner `catch` throws. A `throw` statement is followed.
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
