---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/no-legacy-modules'
description: 'disallow importing from `svelte/store`, `svelte/legacy` and `$app/stores`'
---

# svelte/no-legacy-modules

> disallow importing from `svelte/store`, `svelte/legacy` and `$app/stores`

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>

## :book: Rule Details

This rule reports imports and exports from modules that have a newer replacement since Svelte 5:

- `svelte/store`: use runes, such as `$state` in a `.svelte.js` file. `fromStore` and `toStore` are allowed, because they connect stores to runes. Import them by name.
- `svelte/legacy`: its functions only exist to help with the migration to Svelte 5, and are deprecated.
- `$app/stores`: use `$app/state`, which was added in SvelteKit 2.12. `$app/stores` was removed in SvelteKit 3.

Type imports are not reported.

<!--eslint-skip-->

```svelte
<script>
  /* eslint svelte/no-legacy-modules: "error" */
  // ✓ GOOD
  import { page } from '$app/state';
  import { fromStore } from 'svelte/store';

  // ✗ BAD
  import { page as pageStore } from '$app/stores';
  import { run } from 'svelte/legacy';
  import { writable } from 'svelte/store';
</script>
```

`svelte/store` is not deprecated. Stores are [still a good solution](https://svelte.dev/docs/svelte/stores#When-to-use-stores) for complex asynchronous data streams, or if you need manual control over updating values. If your app uses them for this, add `svelte/store` to `ignoreModules`.

Check these before you replace `$app/stores`:

- `$app/state` needs SvelteKit 2.12. Add `$app/stores` to `ignoreModules` if you use an older version.
- `$app/state` only works with runes. For example, `$: id = page.params.id` does not update, so migrate the component to runes first.

## :wrench: Options

```json
{
  "svelte/no-legacy-modules": [
    "error",
    {
      "ignoreModules": []
    }
  ]
}
```

- `ignoreModules` ... Modules that are not reported. The possible values are `"svelte/store"`, `"svelte/legacy"` and `"$app/stores"`. Default: `[]`.

## :couple: Related Rules

- [svelte/no-svelte-internal](./no-svelte-internal.md)
- [no-restricted-imports](https://eslint.org/docs/latest/rules/no-restricted-imports)

## :books: Further Reading

- [Svelte - When to use stores](https://svelte.dev/docs/svelte/stores#When-to-use-stores)
- [Svelte - svelte/legacy](https://svelte.dev/docs/svelte/svelte-legacy)
- [SvelteKit - $app/state](https://svelte.dev/docs/kit/$app-state)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/no-legacy-modules.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/no-legacy-modules.ts)
