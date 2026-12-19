---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/no-legacy-component-creation'
description: 'disallow creating components with `new` in favor of `mount` or `hydrate`'
---

# svelte/no-legacy-component-creation

> disallow creating components with `new` in favor of `mount` or `hydrate`

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>
- :wrench: The `--fix` option on the [command line](https://eslint.org/docs/user-guide/command-line-interface#fixing-problems) can automatically fix some of the problems reported by this rule.

## :book: Rule Details

This rule reports creating a component with `new`. In Svelte 5 components are functions, and `compatibility.componentApi`, which keeps `new` working, is deprecated since Svelte 5.62. Use `mount` or `hydrate` instead.

Only default imports from `.svelte` files that are called with a `target` option are reported.

<!--eslint-skip-->

```svelte
<script>
  /* eslint svelte/no-legacy-component-creation: "error" */
  import { mount } from 'svelte';
  import App from './App.svelte';

  // ✓ GOOD
  const app = mount(App, { target: document.body });

  // ✗ BAD
  const legacyApp = new App({ target: document.body });
</script>
```

The auto-fix uses `mount`. It only runs if the created instance is not used in the file (`export default` is allowed), because `mount` does not return `$set`, `$on` or `$destroy`. It also skips options that `mount` does not support, such as `hydrate`.

Note that `mount` plays intro transitions by default. Pass `intro: false` to turn them off.

## :wrench: Options

Nothing.

## :books: Further Reading

- [Svelte - Imperative component API](https://svelte.dev/docs/svelte/imperative-component-api)
- [Svelte 5 migration guide - Components are no longer classes](https://svelte.dev/docs/svelte/v5-migration-guide#Components-are-no-longer-classes)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/no-legacy-component-creation.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/no-legacy-component-creation.ts)
