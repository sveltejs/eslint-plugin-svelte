---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/no-svelte-component'
description: 'disallow `<svelte:component>`, since components are dynamic in runes mode'
---

# svelte/no-svelte-component

> disallow `<svelte:component>`, since components are dynamic in runes mode

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>
- :wrench: The `--fix` option on the [command line](https://eslint.org/docs/user-guide/command-line-interface#fixing-problems) can automatically fix some of the problems reported by this rule.

## :book: Rule Details

This rule reports `<svelte:component>`, which is deprecated in Svelte 5. In runes mode, `<X>` renders again when `X` changes.

<!--eslint-skip-->

```svelte
<script>
  /* eslint svelte/no-svelte-component: "error" */
  let { X, item } = $props();
</script>

<!-- ✓ GOOD -->
<X />
<item.component />

<!-- ✗ BAD -->
<svelte:component this={X} />
<svelte:component this={item.component} />
```

The auto-fix only runs in runes mode, because `<X>` is not dynamic in legacy mode. It also needs an expression that can be used as a tag name. For other expressions, such as `cond ? A : B`, create a `$derived` value first.

Svelte does not treat plain variables, named imports and imports from JavaScript modules as dynamic. `<X>` throws an error if such a value is `null` or `undefined`, but `<svelte:component this={X}>` renders nothing. So these are reported but not fixed. The default import of a `.svelte` file is fixed, because it is always a component.

Before Svelte 5.48.3, nothing is fixed, because `<X>` throws an error on the server if `X` is `null` or `undefined`.

Variables from `let:X`, or from `{@const X}` directly inside a component, are not fixed. Variables declared with a rune are not fixed if the file also has a variable with the name of the rune, such as `state` for `$state`.

The auto-fix does nothing if the file has a `svelte-ignore svelte_component_deprecated` comment. Remove the comment first.

A tag with an unquoted value that ends with `/`, such as `href=/docs/`, is also not fixed. Add quotes first.

## :wrench: Options

Nothing.

## :books: Further Reading

- [Svelte - `<svelte:component>`](https://svelte.dev/docs/svelte/legacy-svelte-component)
- [Svelte - `svelte_component_deprecated`](https://svelte.dev/docs/svelte/compiler-warnings#svelte_component_deprecated)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/no-svelte-component.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/no-svelte-component.ts)
