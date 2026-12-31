---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/no-legacy-slots'
description: 'disallow slots in favor of snippets'
---

# svelte/no-legacy-slots

> disallow slots in favor of snippets

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>
- :bulb: Some problems reported by this rule are manually fixable by editor [suggestions](https://eslint.org/docs/developer-guide/working-with-rules#providing-suggestions).

## :book: Rule Details

This rule reports the slot syntax, which is deprecated in Svelte 5: `<slot>`, `$$slots`, `slot="..."` on children of a component, `let:` and `<svelte:fragment>`. Use snippets instead.

Native slots of custom elements are not reported. The rule recognizes `<svelte:options customElement="my-element" />`, but not `customElement={null}`, which Svelte ignores. If you enable custom elements with `compilerOptions.customElement` in `svelte.config.js`, pass that config to ESLint as `parserOptions.svelteConfig` (see the [User Guide](../user-guide.md#configuration)). A `<slot>` inside `<template shadowrootmode="open">` is also native and not reported.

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

The rule gives a suggestion that changes content with a `slot="name"` attribute into a snippet. Svelte also renders it in a component that still uses `<slot name="name">`.

The rule cannot see the component that receives the content, so check these before you apply the suggestion:

- The snippet is also passed as a prop. If the component has a normal prop with the same name, such as `export let header = 'Untitled'`, the snippet replaces its value.
- If the component still uses `<slot name="name">`, its types do not accept the snippet. `svelte-check` reports an error, and the snippet parameters have no types.
- The `slot` attribute is removed. Styles in other files that use `[slot="name"]`, and child components that read a `slot` prop, no longer see it.

These are reported without a suggestion:

- `<slot>` and `$$slots`, because a component that renders snippets no longer accepts `slot="..."` content.
- `let:` on the component itself, and `slot="default"`. Named slots of the same component have no suggestion either.
- Elements that have `{@const}` as a direct child, and named slots of a component that has `{@const}`, `{const ...}` or `{let ...}` as a direct child.
- Named slots that use a variable with the same name as another snippet of the component, because the snippet hides the variable. The same applies if a component inside the slot declares the name with `let:`, because the rule cannot tell which variable is used.
- Named slots with `bind:group` on a property of a `let:` variable, such as `bind:group={form.answer}` with `let:form`, because Svelte does not allow it with snippet parameters.
- Slot names that cannot be used as a snippet name, or that are already used in the component.
- Named slots of a component with a spread attribute, because the spread may contain a prop with the same name.
- Named slots in a file with a `[slot]` selector in `<style>`.
- Elements without an end tag, such as `<p slot="name">text` before `</Foo>`, and `<svelte:fragment>` if its last element has no end tag.

## :wrench: Options

Nothing.

## :books: Further Reading

- [Svelte - `{#snippet ...}`](https://svelte.dev/docs/svelte/snippet)
- [Svelte 5 migration guide - Snippets instead of slots](https://svelte.dev/docs/svelte/v5-migration-guide#Snippets-instead-of-slots)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/no-legacy-slots.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/no-legacy-slots.ts)
