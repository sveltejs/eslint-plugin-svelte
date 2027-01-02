---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/no-index-as-each-key'
description: 'disallow using the index as the key of an `{#each}` block'
---

# svelte/no-index-as-each-key

> disallow using the index as the key of an `{#each}` block

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>

## :book: Rule Details

This rule reports `{#each}` blocks that use the index as the key. The key must identify the item, but the index only identifies the position. With the index as the key, Svelte updates the block as if it had no key. If you remove the first item, the last element is removed instead, and things like the text in an `<input>` stay at the same position.

<!--eslint-skip-->

```svelte
<script>
  /* eslint svelte/no-index-as-each-key: "error" */
</script>

<!-- ✓ GOOD -->
{#each things as thing, index (thing.id)}
  <Thing {index} name={thing.name} />
{/each}

<!-- ✗ BAD -->
{#each things as thing, index (index)}
  <Thing {index} name={thing.name} />
{/each}

{#each things as thing, index (`thing-${index}`)}
  <Thing {index} name={thing.name} />
{/each}
```

Keys that also use the item, such as `` `${thing.name}-${index}` ``, are not reported. Blocks that do not use the item, such as `{#each { length: 8 }, index (index)}` and `{#each Array(8) as _, index (index)}`, are not reported either, because it does not matter which item an element belongs to.

If the items have no unique value and never move, you can leave out the key. If you also use [svelte/require-each-key](./require-each-key.md), which reports blocks without a key, disable one of the two rules for that block.

## :wrench: Options

Nothing.

## :couple: Related Rules

- [svelte/require-each-key](./require-each-key.md)
- [svelte/valid-each-key](./valid-each-key.md)

## :books: Further Reading

- [Svelte - Best practices > Each blocks](https://svelte.dev/docs/svelte/best-practices#Each-blocks)
- [Svelte - Keyed each blocks](https://svelte.dev/docs/svelte/each#Keyed-each-blocks)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/no-index-as-each-key.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/no-index-as-each-key.ts)
