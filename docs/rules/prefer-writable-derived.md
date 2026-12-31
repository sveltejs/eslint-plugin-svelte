---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/prefer-writable-derived'
description: 'Prefer using writable $derived instead of $state and $effect'
since: 'v3.6.0'
---

# svelte/prefer-writable-derived

> Prefer using writable $derived instead of $state and $effect

- :gear: This rule is included in `"plugin:svelte/recommended"`.
- :bulb: Some problems reported by this rule are manually fixable by editor [suggestions](https://eslint.org/docs/developer-guide/working-with-rules#providing-suggestions).

## :book: Rule Details

This rule reports when you use a combination of `$state` and `$effect` to create a derived value that can be written to. It encourages using the more concise and clearer `$derived` syntax instead.

<!--eslint-skip-->

```svelte
<script>
  /* eslint svelte/prefer-writable-derived: "error" */
  const { initialValue } = $props();

  // ✓ GOOD
  let value1 = $derived(initialValue);

  // ✗ BAD
  let value2 = $state(initialValue);
  $effect(() => {
    value2 = initialValue;
  });
</script>
```

The rule specifically looks for patterns where:

1. You initialize a variable with `$state()`
2. You then use `$effect()` or `$effect.pre()` to assign a new value to that same variable
3. The effect function contains only a single assignment statement

When this pattern is detected, the rule suggests refactoring to use `$derived()` instead, which provides the same functionality in a more concise way.

The rule does not report a variable whose object may be mutated (e.g. `value.name = 'foo'`, `bind:value={value.name}` or `value.push(item)`). `$state` makes arrays and plain objects [deeply reactive](https://svelte.dev/docs/svelte/$state#Deep-state), but [`$derived` does not](https://svelte.dev/docs/svelte/$derived#Deriveds-and-reactivity), so such mutations would no longer update the UI.

To be safe, the rule reports a variable only when it can see every use of the object:

- If every value assigned to the variable is a primitive (e.g. `count * 2` or `String(name).trim()`), the object can't be mutated, so the rule reports it. The code itself has to show this: `other.name.trim()` or `other.items.length` doesn't count, because `other` may have its own `trim()` or `length`. Of the bindings, only `checked`, `indeterminate`, `open`, `value` (not of `<select>`), `innerHTML`, `innerText` and `textContent` of HTML elements count as primitives.
- It follows values that share the object or a part of it: `const { profile } = value`, `{#each value.items as item}`, `{#await value then result}`, parameters of callbacks of built-in array methods (e.g. `value.items.filter((item) => ...)`), results of such methods (e.g. `value.items.slice()` or `[...value.items]`), `sort()` and `reverse()` of such a new array, object literals without functions (e.g. `value = { ...value, name }`, `Object.assign({}, value)` or `value.items.map((item) => ({ label: item.name }))`), and `$derived(...)`.
- Values that are not a part of the object are not followed: `length` of an array that the code makes (e.g. `value.items.filter(fn).length` or `const { length } = value.items.filter(fn)`, also through a constant, `$derived(...)`, or `??`, `||` and `?:` when every value is such an array), the index parameter of a callback, keys of `Object.entries(value)` (e.g. `entry[0]` in `{#each Object.entries(value) as entry}`), and results of `map()` or `reduce()` whose callback returns no part of the object (e.g. `value.items.map((item) => item.name.trim())`).
- Reading is fine: text and attributes of HTML elements in the template, rendering it as a component or a tag name (e.g. `<value.Icon />` or `<svelte:element this={value.tag}>`), built-in methods that don't mutate (e.g. `value.items.includes(x)`, `value.name.trim()`), `includes()`, `indexOf()`, `localeCompare()` and similar methods of a string, of an array literal, of a new array such as `Object.keys(x)` or of a part of the object (e.g. `value.ids.includes(value.id)` or `a.name.localeCompare(b.name)`), methods of a string that the code makes (e.g. `String(id).toLowerCase().split(value)`), `new Date(value.date)`, `--css-prop={value.color}` on a component, and functions such as `JSON.stringify(value)`, `$state.snapshot(value)`, `console.log(value)` and `localStorage.setItem('name', value.name)`.
- Any other use is treated as a mutation. This includes:
  - calling a mutating or unknown method (e.g. `value.push(item)`, `value.sort()` or `value.save()`), also on a copy such as `[...value].push(item)`;
  - returning it from the second argument of `JSON.parse()`;
  - passing the object or a part of it to any other function or class, including local functions and snippets (e.g. `setContext('user', value)`, `select(value.id)`, `new Set(value.ids)`, `Map.groupBy(value, fn)`, `Object.fromEntries(value.pairs)`, `other.includes(value)` or `{@render row(value)}`);
  - assigning it to a store (e.g. `$store = value`), which calls the `set()` method of the store;
  - returning it from a function. The exceptions are `$derived.by()`, a function whose calls are all visible (the rule follows the results, e.g. `{getItem(1).name}`), a getter in `bind:value={get, set}` of an HTML element other than `<select>`, an event handler (e.g. `onclick={() => (value = value.slice(1))}` on an HTML element, but not on a component, `<slot>`, `{@attach}`, `use:` or `$effect`), and returning a callback parameter (or a part of it, also through a local variable) from a callback of a built-in array method;
  - storing it in another object (e.g. `box.user = value` or `document.title = value.name`), or in an object literal that has functions, spreads an object that may have functions (e.g. `{ ...other, name: value.name }`), or has a key such as `map` that is the name of a built-in method;
  - giving it as an attribute to a component, a custom element, `<svelte:element>` or `<slot>`, or as `value` of `<option>` or of an `<input>` with `bind:group`. `<option>{value}</option>` without a `value` attribute also counts. Giving `value.items.length` to a component counts too, but comparisons such as `value.items.length > 0` don't;
  - `bind:` of a part of it, or of an `{#each}` item;
  - `instanceof` with a class that is not a global identifier;
  - a default value of a prop or an assignment to a prop (a custom element exposes it).

The rule assumes that the object is data: it doesn't have getters, setters or methods that change it (e.g. `{ get first() { this.items[0].done = true } }`). `$state` proxies such plain objects too, so if the object has them, check it yourself before applying the suggestion. It also assumes that global names such as `JSON`, `console` and `Array` are the built-in ones.

<!--eslint-skip-->

```svelte
<script>
  /* eslint svelte/prefer-writable-derived: "error" */
  const { data } = $props();

  // ✓ GOOD
  let user = $state(data.user);
  $effect(() => {
    user = data.user;
  });
</script>

<input bind:value={user.name} />
```

## :wrench: Options

Nothing.

- This rule has no options.

## :books: Further Reading

- [Svelte Documentation on Reactivity Primitives](https://svelte.dev/docs/svelte-components#script-2-assignments-are-reactive)
- [Svelte RFC for Reactivity Primitives](https://github.com/sveltejs/rfcs/blob/rfc-better-primitives/text/0000-better-primitives.md)

## :rocket: Version

This rule was introduced in eslint-plugin-svelte v3.6.0

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/prefer-writable-derived.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/prefer-writable-derived.ts)
