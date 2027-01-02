---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/require-svelte-ignore-description'
description: 'require a description in `svelte-ignore` comments'
---

# svelte/require-svelte-ignore-description

> require a description in `svelte-ignore` comments

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>

## :book: Rule Details

This rule reports `svelte-ignore` comments that do not explain why the warning is ignored. Write the reason in parentheses after the last code. This is the format that the [Svelte docs](https://svelte.dev/docs/svelte/compiler-warnings) use.

<!--eslint-skip-->

```svelte
<script>
  /* eslint svelte/require-svelte-ignore-description: "error" */
  let { value } = $props();

  // ✓ GOOD
  // svelte-ignore state_referenced_locally (only the first value is needed)
  const first = value;

  // ✗ BAD
  // svelte-ignore state_referenced_locally
  const initial = value;
</script>

<!-- ✓ GOOD -->
<!-- svelte-ignore a11y_autofocus (this is the only input of the dialog) -->
<input autofocus />

<!-- ✗ BAD -->
<!-- svelte-ignore a11y_autofocus -->
<input autofocus />
```

One description is enough for all codes of a comment.

## :wrench: Options

Nothing.

## :couple: Related Rules

- [svelte/no-unused-svelte-ignore](./no-unused-svelte-ignore.md)
- [@eslint-community/eslint-comments/require-description](https://eslint-community.github.io/eslint-plugin-eslint-comments/rules/require-description.html)

## :books: Further Reading

- [Svelte - Compiler warnings](https://svelte.dev/docs/svelte/compiler-warnings)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/require-svelte-ignore-description.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/require-svelte-ignore-description.ts)
