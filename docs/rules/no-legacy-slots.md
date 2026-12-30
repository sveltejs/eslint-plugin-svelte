---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/no-legacy-slots'
description: 'disallow slots in favor of snippets'
---

# svelte/no-legacy-slots

> disallow slots in favor of snippets

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>
- :wrench: The `--fix` option on the [command line](https://eslint.org/docs/user-guide/command-line-interface#fixing-problems) can automatically fix some of the problems reported by this rule.

## :book: Rule Details

This rule reports the slot syntax, which is deprecated in Svelte 5: `<slot>`, `$$slots`, `slot="..."` on children of a component, `let:` and `<svelte:fragment>`. Use snippets instead.

Native slots of custom elements are not reported.

<!--eslint-skip-->

```svelte
<script>
  /* eslint svelte/no-legacy-slots: "error" */
  import Foo from './Foo.svelte';
  let { children } = $props();
</script>

<!-- ✓ GOOD -->
{@render children?.()}
<Foo>
  {#snippet header({ title })}
    <h1>{title}</h1>
  {/snippet}
</Foo>

<!-- ✗ BAD -->
<slot />
<Foo>
  <h1 slot="header" let:title>{title}</h1>
</Foo>
```

The auto-fix changes content with a `slot="name"` attribute into a snippet. This also works if the component still uses `<slot name="name">`.

These are reported but not fixed:

- `<slot>` and `$$slots`, because a component that renders snippets no longer accepts `slot="..."` content.
- `let:` on the component itself, and `slot="default"`. Named slots of the same component are not fixed either.
- Elements that have `{@const}` as a direct child, and named slots of a component that has one.
- Slot names that cannot be used as a snippet name, or that are already used in the component.

## :wrench: Options

Nothing.

## :books: Further Reading

- [Svelte - `{#snippet ...}`](https://svelte.dev/docs/svelte/snippet)
- [Svelte 5 migration guide - Snippets instead of slots](https://svelte.dev/docs/svelte/v5-migration-guide#Snippets-instead-of-slots)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/no-legacy-slots.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/no-legacy-slots.ts)
