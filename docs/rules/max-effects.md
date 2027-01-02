---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/max-effects'
description: 'enforce a maximum number of `$effect` calls in a component'
---

# svelte/max-effects

> enforce a maximum number of `$effect` calls in a component

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>

## :book: Rule Details

This rule reports components with too many `$effect` and `$effect.pre` calls. The Svelte docs call effects an escape hatch that [should mostly be avoided](https://svelte.dev/docs/svelte/best-practices#$effect). Many effects in one component are hard to follow, because they can start each other.

<!--eslint-skip-->

```svelte
<script>
  /* eslint svelte/max-effects: ["error", { "max": 1 }] */
  let { value } = $props();

  // ✓ GOOD
  $effect(() => {
    console.log(value);
  });

  // ✗ BAD
  $effect(() => {
    document.title = value;
  });
</script>
```

The rule reports each component once, at the first call over the limit. `.svelte.js` and `.svelte.ts` files are not checked.

To get below the limit:

- Use `$derived` for values that depend on other state.
- Move code that reacts to the user into event handlers.
- Use [attachments](https://svelte.dev/docs/svelte/@attach) to work with elements.
- Split the component.

## :wrench: Options

```json
{
  "svelte/max-effects": [
    "error",
    {
      "max": 4
    }
  ]
}
```

- `max` ... The maximum number of effects in a component. With `0`, effects are not allowed. Default: `4`.

## :couple: Related Rules

- [svelte/max-lines-per-block](./max-lines-per-block.md)
- [svelte/prefer-writable-derived](./prefer-writable-derived.md)

## :books: Further Reading

- [Svelte - Best practices > $effect](https://svelte.dev/docs/svelte/best-practices#$effect)
- [Svelte - When not to use $effect](https://svelte.dev/docs/svelte/$effect#When-not-to-use-$effect)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/max-effects.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/max-effects.ts)
