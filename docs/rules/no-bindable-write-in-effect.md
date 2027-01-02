---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/no-bindable-write-in-effect'
description: 'disallow assigning to `$bindable` props in `$effect`'
---

# svelte/no-bindable-write-in-effect

> disallow assigning to `$bindable` props in `$effect`

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>

## :book: Rule Details

This rule reports assignments to `$bindable` props in `$effect` and `$effect.pre`. If the parent uses `bind:`, such an assignment changes the state of the parent from an effect of the child. This is hard to follow, updates the parent again after it rendered, and can start an endless loop if the parent also sets the value.

<!--eslint-skip-->

```svelte
<script>
  /* eslint svelte/no-bindable-write-in-effect: "error" */
  let { value = $bindable('') } = $props();

  let text = $state('');

  // ✗ BAD
  $effect(() => {
    value = text.trim();
  });
</script>

<!-- ✓ GOOD -->
<input bind:value={() => value, (text) => (value = text.trim())} />
```

Only assignments to the prop itself are reported, not changes of its properties, such as `value.name = 'Svelte'`. Assignments that run later, such as in a timer, in an event handler, after an `await` or in another function that the effect calls, are not reported.

## :wrench: Options

Nothing.

## :couple: Related Rules

- [svelte/prefer-writable-derived](./prefer-writable-derived.md)

## :books: Further Reading

- [Svelte - Function bindings](https://svelte.dev/docs/svelte/bind#Function-bindings)
- [Svelte - Best practices > $effect](https://svelte.dev/docs/svelte/best-practices#$effect)
- [Svelte - $bindable](https://svelte.dev/docs/svelte/$bindable)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/no-bindable-write-in-effect.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/no-bindable-write-in-effect.ts)
