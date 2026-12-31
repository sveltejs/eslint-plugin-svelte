---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/no-script-context-module'
description: 'disallow `<script context="module">` in favor of `<script module>`'
since: 'v3.26.0'
---

# svelte/no-script-context-module

> disallow `<script context="module">` in favor of `<script module>`

- :wrench: The `--fix` option on the [command line](https://eslint.org/docs/user-guide/command-line-interface#fixing-problems) can automatically fix some of the problems reported by this rule.

## :book: Rule Details

This rule reports `<script context="module">`, which is deprecated in Svelte 5. Use the `module` attribute instead.

<!--eslint-skip-->

```svelte
<!-- ✓ GOOD -->
<script module>
  /* eslint svelte/no-script-context-module: "error" */
  export const a = 1;
</script>

<!-- ✗ BAD -->
<script context="module">
  export const a = 1;
</script>
```

## :wrench: Options

Nothing.

## :books: Further Reading

- [Svelte - `<script module>`](https://svelte.dev/docs/svelte/svelte-files#script-module)
- [Svelte - `script_context_deprecated`](https://svelte.dev/docs/svelte/compiler-warnings#script_context_deprecated)

## :rocket: Version

This rule was introduced in eslint-plugin-svelte v3.26.0

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/no-script-context-module.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/no-script-context-module.ts)
