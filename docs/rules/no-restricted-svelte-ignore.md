---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/no-restricted-svelte-ignore'
description: 'disallow specific warning codes in `svelte-ignore` comments'
---

# svelte/no-restricted-svelte-ignore

> disallow specific warning codes in `svelte-ignore` comments

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>

## :book: Rule Details

This rule reports `svelte-ignore` comments for the warning codes that you list. Use it for warnings that should always be fixed. Without options, the rule does nothing.

<!--eslint-skip-->

```svelte
<script>
  /* eslint svelte/no-restricted-svelte-ignore: ["error", "state_referenced_locally"] */
  let { value } = $props();

  // ✗ BAD
  // svelte-ignore state_referenced_locally
  const doubled = value * 2;
</script>

<!-- ✓ GOOD -->
<!-- svelte-ignore a11y_autofocus -->
<input autofocus />
```

## :wrench: Options

```json
{
  "svelte/no-restricted-svelte-ignore": [
    "error",
    "state_referenced_locally",
    {
      "codes": ["/^a11y_/"],
      "message": "Fix the accessibility problem instead."
    }
  ]
}
```

Each option is a code, or an object with the properties below. If several options match a code, the first one is used.

- `codes` ... The codes that are not allowed.
- `message` ... A custom message for these codes.

A code can be a regular expression, such as `"/^a11y_/"`. Codes of Svelte 3 and 4, such as `a11y-autofocus`, are treated the same as their new names in Svelte 5, such as `a11y_autofocus`. Use the new names in regular expressions.

## :couple: Related Rules

- [svelte/no-unused-svelte-ignore](./no-unused-svelte-ignore.md)
- [@eslint-community/eslint-comments/no-restricted-disable](https://eslint-community.github.io/eslint-plugin-eslint-comments/rules/no-restricted-disable.html)

## :books: Further Reading

- [Svelte - Compiler warnings](https://svelte.dev/docs/svelte/compiler-warnings)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/no-restricted-svelte-ignore.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/no-restricted-svelte-ignore.ts)
