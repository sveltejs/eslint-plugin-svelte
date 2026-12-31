---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/no-class-directive'
description: 'disallow `class:` directives in favor of the `class` attribute'
---

# svelte/no-class-directive

> disallow `class:` directives in favor of the `class` attribute

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>
- :bulb: Some problems reported by this rule are manually fixable by editor [suggestions](https://eslint.org/docs/developer-guide/working-with-rules#providing-suggestions).

## :book: Rule Details

This rule reports `class:` directives, which are deprecated since Svelte 5.62. Since Svelte 5.16.3, the `class` attribute accepts objects and arrays, so it can do the same thing. The rule does nothing on Svelte versions before 5.16.3.

It reports once per element, because all directives on an element are replaced together.

<!--eslint-skip-->

```svelte
<script>
  /* eslint svelte/no-class-directive: "error" */
  let { active, enabled } = $props();
</script>

<!-- ✓ GOOD -->
<div class={{ active, disabled: !enabled }}>...</div>
<div class={['card', { active }]}>...</div>

<!-- ✗ BAD -->
<div class:active class:disabled={!enabled}>...</div>
<div class="card" class:active>...</div>
```

The rule gives a suggestion, not an auto-fix, because the `class` attribute differs from `class:` in some cases:

- A `class:` directive also removes a class that comes from the `class` attribute when its condition is falsy. An object in `class` does not always do this. The rule does not look for class names inside expressions, so check it if `class` has an expression.
- A `class:` directive only adds and removes its own class. An object in `class` can replace the whole class list when it changes. Check it if other code adds classes to the element, for example with `classList`.

The rule only reports, without a suggestion, if the text of `class` already has the same class name, or if the element has spread attributes, an action, an attachment or `await` in its class. The same applies if one of several class expressions has a function call, because the call would run again when another expression changes.

This rule is the opposite of [svelte/prefer-class-directive](./prefer-class-directive.md). Do not enable both. The `all` config enables every rule, so turn one of them off if you use it:

```js
export default [...svelte.configs.all, { rules: { 'svelte/prefer-class-directive': 'off' } }];
```

## :wrench: Options

Nothing.

## :books: Further Reading

- [Svelte - class](https://svelte.dev/docs/svelte/class)
- [Svelte - `class_directive_deprecated`](https://svelte.dev/docs/svelte/compiler-warnings#class_directive_deprecated)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/no-class-directive.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/no-class-directive.ts)
