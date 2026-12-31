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

`$state` makes arrays and plain objects [deeply reactive](https://svelte.dev/docs/svelte/$state#Deep-state), but [`$derived` does not](https://svelte.dev/docs/svelte/$derived#Deriveds-and-reactivity). So the rule reports a variable only when every use of its object is known to only read it:

- Reads are, for example, `{value.name}`, `{#if value}`, `value.length > 0`, `value.includes(x)`, `<p title={value.name}>` and `JSON.stringify(value)`.
- Values that share the object are followed until they are read, for example `const { items } = value`, `{#each value as item}`, `value.filter((item) => item.done)` and `[...value]`. Assigning a new value, such as `value = value.filter((item) => item.done)`, is fine.
- Any other use counts as a change, for example `value.name = 'foo'`, `value.push(x)`, `bind:value={value.name}`, `<Child {value} />` and `save(value)`.

A variable that only gets primitives, such as `count * 2`, is always reported.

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

### Limitations

- The rule may miss variables that are safe. It does not follow what your own functions get or return (including `() => (value = x)`), callbacks that are not inline arrow functions, or most arguments of methods. For example, it does not report `value` for `select(value.id)`, `$derived.by(getName)`, `rows.filter((row) => row.name.includes(value))`, `Array.from(value, fn)`, `JSON.stringify(value, keys)` or `<Child count={value.length} />`.
- The rule assumes that the object is data. If it has getters or methods that change it, check the suggestion yourself.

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
