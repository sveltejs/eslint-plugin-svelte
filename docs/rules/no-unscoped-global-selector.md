---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/no-unscoped-global-selector'
description: 'disallow `:global` selectors that are not limited to the component'
---

# svelte/no-unscoped-global-selector

> disallow `:global` selectors that are not limited to the component

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>

## :book: Rule Details

This rule reports `:global` selectors that are not combined with an element of the component. Such a selector applies to the whole app, and it stays active as long as the styles of the component are loaded. Limit it to an element of the component, or move the styles to a global CSS file.

<!--eslint-skip-->

```svelte
<script>
  /* eslint svelte/no-unscoped-global-selector: "error" */
  import Child from './Child.svelte';
</script>

<div class="wrapper">
  <Child />
</div>

<style>
  /* ✓ GOOD */
  .wrapper :global(.title) {
    color: red;
  }

  :global(.dark) .wrapper {
    color: white;
  }

  .wrapper :global {
    p {
      color: blue;
    }
  }

  /* ✗ BAD */
  :global(.title) {
    color: red;
  }

  :global {
    p {
      color: blue;
    }
  }
</style>
```

`:root` and `:host` without `:global` are not reported. The rule checks CSS, PostCSS and SCSS.

In a layout or another component that should set global styles, disable the rule for the file.

## :wrench: Options

Nothing.

## :couple: Related Rules

- [svelte/consistent-selector-style](./consistent-selector-style.md)

## :books: Further Reading

- [Svelte - Global styles](https://svelte.dev/docs/svelte/global-styles)
- [Svelte - Best practices > Styling child components](https://svelte.dev/docs/svelte/best-practices#Styling-child-components)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/no-unscoped-global-selector.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/no-unscoped-global-selector.ts)
