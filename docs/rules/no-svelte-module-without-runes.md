---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/no-svelte-module-without-runes'
description: 'disallow `.svelte.js` and `.svelte.ts` files that do not use runes'
---

# svelte/no-svelte-module-without-runes

> disallow `.svelte.js` and `.svelte.ts` files that do not use runes

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>

## :book: Rule Details

This rule reports `.svelte.js` and `.svelte.ts` files that do not use any rune. Svelte only needs this file name to compile runes. Without runes nothing in the file becomes reactive, but its name tells the reader that it has reactive state.

<!--eslint-skip-->

```js
/* eslint svelte/no-svelte-module-without-runes: "error" */
// ✓ GOOD: counter.svelte.js
export const counter = $state({ count: 0 });
```

<!--eslint-skip-->

```js
/* eslint svelte/no-svelte-module-without-runes: "error" */
// ✗ BAD: add.svelte.js
export const add = (a, b) => a + b;
```

These files are not reported:

- Files with an `import` or `export` statement for `svelte/reactivity`, `svelte/reactivity/window` or `svelte/motion`. Their classes, such as `SvelteMap` and `Tween`, are reactive without runes.
- Empty files.
- Files with another name, such as `counter.svelte.test.js`.

## :wrench: Options

Nothing.

## :books: Further Reading

- [Svelte - .svelte.js and .svelte.ts files](https://svelte.dev/docs/svelte/svelte-js-files)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/no-svelte-module-without-runes.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/no-svelte-module-without-runes.ts)
