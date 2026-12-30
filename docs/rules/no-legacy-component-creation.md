---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/no-legacy-component-creation'
description: 'disallow creating components with `new` in favor of `mount` or `hydrate`'
---

# svelte/no-legacy-component-creation

> disallow creating components with `new` in favor of `mount` or `hydrate`

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>
- :bulb: Some problems reported by this rule are manually fixable by editor [suggestions](https://eslint.org/docs/developer-guide/working-with-rules#providing-suggestions).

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

The rule gives a suggestion that uses `mount`, but only if the created instance is not used in the file (`export default` is allowed). It also gives no suggestion for options that `mount` does not support, such as `hydrate`.

`mount` is not the same as `new`, so check these before you apply the suggestion:

- `mount` returns the exports of the component, without `$set`, `$on` and `$destroy`. Use [`unmount`](https://svelte.dev/docs/svelte/svelte#unmount) instead of `$destroy`, also in files that import the instance.
- `mount` does not run `onMount` and effects right away. Call [`flushSync()`](https://svelte.dev/docs/svelte/svelte#flushSync) after it if the next code needs them.
- `mount` plays intro transitions by default. Pass `intro: false` to turn them off.

## :wrench: Options

Nothing.

## :books: Further Reading

- [Svelte - Imperative component API](https://svelte.dev/docs/svelte/imperative-component-api)
- [Svelte 5 migration guide - Components are no longer classes](https://svelte.dev/docs/svelte/v5-migration-guide#Components-are-no-longer-classes)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/no-legacy-component-creation.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/no-legacy-component-creation.ts)
