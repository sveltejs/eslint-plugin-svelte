---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/no-svelte-self'
description: 'disallow `<svelte:self>` in favor of importing the component itself'
---

# svelte/no-svelte-self

> disallow `<svelte:self>` in favor of importing the component itself

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>
- :bulb: Some problems reported by this rule are manually fixable by editor [suggestions](https://eslint.org/docs/developer-guide/working-with-rules#providing-suggestions).

## :book: Rule Details

This rule reports `<svelte:self>`, which is deprecated in Svelte 5. A component can import itself instead.

<!--eslint-skip-->

```svelte
<script>
  /* eslint svelte/no-svelte-self: "error" */
  import Tree from './Tree.svelte';
  let { depth } = $props();
</script>

{#if depth > 0}
  <!-- ✓ GOOD -->
  <Tree depth={depth - 1} />

  <!-- ✗ BAD -->
  <svelte:self depth={depth - 1} />
{/if}
```

The suggestion makes the component name from the file name and adds the import. It is not an auto-fix, because TypeScript does not check the props of `<svelte:self>`. After the change it checks them, and can report new type errors.

There is no suggestion in these cases:

- The name is already used in the file.
- The file has a script with `src`. Preprocessors can ignore `src` if the script has content.
- The element has a spread attribute, and the component uses `$$props` or `$$restProps`. TypeScript would report the required props as missing.
- The element forwards an event, such as `on:select` without a value, or a slot with `let:` and `<slot>`. The type of the component would depend on itself.
- The file has no script, and `preserveWhitespace` is on. The new lines after the new script would be rendered.
- The file has a `svelte-ignore svelte_self_deprecated` comment. Remove the comment first.

## :wrench: Options

Nothing.

## :books: Further Reading

- [Svelte - `<svelte:self>`](https://svelte.dev/docs/svelte/legacy-svelte-self)
- [Svelte - `svelte_self_deprecated`](https://svelte.dev/docs/svelte/compiler-warnings#svelte_self_deprecated)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/no-svelte-self.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/no-svelte-self.ts)
