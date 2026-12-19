---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/no-class-directive'
description: 'disallow `class:` directives in favor of the `class` attribute'
---

# svelte/no-class-directive

> disallow `class:` directives in favor of the `class` attribute

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>
- :wrench: The `--fix` option on the [command line](https://eslint.org/docs/user-guide/command-line-interface#fixing-problems) can automatically fix some of the problems reported by this rule.
- :bulb: Some problems reported by this rule are manually fixable by editor [suggestions](https://eslint.org/docs/developer-guide/working-with-rules#providing-suggestions).

## :book: Rule Details

This rule reports `class:` directives, which are deprecated since Svelte 5.62. Since Svelte 5.16, the `class` attribute accepts objects and arrays, so it can do the same thing. The rule does nothing on Svelte versions before 5.16.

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

A `class:` directive also removes a class that comes from the `class` attribute when its condition is falsy. An object in `class` does not always do this, so:

- If `class` has an expression, the rule gives a suggestion instead of an auto-fix.
- If `class` already has the same class name, or the element has spread attributes, the rule only reports.

This rule is the opposite of [svelte/prefer-class-directive](./prefer-class-directive.md). Do not enable both.

## :wrench: Options

Nothing.

## :books: Further Reading

- [Svelte - class](https://svelte.dev/docs/svelte/class)
- [Svelte - `class_directive_deprecated`](https://svelte.dev/docs/svelte/compiler-warnings#class_directive_deprecated)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/no-class-directive.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/no-class-directive.ts)
