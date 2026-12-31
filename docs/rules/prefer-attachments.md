---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/prefer-attachments'
description: 'require attachments (`{@attach}`) instead of actions (`use:`)'
---

# svelte/prefer-attachments

> require attachments (`{@attach}`) instead of actions (`use:`)

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>
- :bulb: Some problems reported by this rule are manually fixable by editor [suggestions](https://eslint.org/docs/developer-guide/working-with-rules#providing-suggestions).

## :book: Rule Details

This rule reports actions (`use:`), which are deprecated since Svelte 5.62. Use attachments (`{@attach ...}`) instead. The rule does nothing on Svelte versions before 5.32, which do not have `fromAction`.

<!--eslint-skip-->

```svelte
<script>
  /* eslint svelte/prefer-attachments: "error" */
  import { fromAction } from 'svelte/attachments';
  import { foo } from './actions.js';
  let { value } = $props();
</script>

<!-- ✓ GOOD -->
<div {@attach fromAction(foo, () => value)}></div>
<div {@attach (node) => console.log(node)}></div>

<!-- ✗ BAD -->
<div use:foo={value}></div>
```

The rule gives a suggestion that wraps the action with `fromAction` and adds the import. It is not an auto-fix, because `fromAction` differs from `use:` in some cases. Check these after applying it:

- An attachment runs in an effect of the element, so listeners can be added in a different order.
- During hydration, `load` and `error` events that fired before the action ran are replayed for `use:`, but not for attachments.
- `update` can run more often. It runs each time something that the argument reads changes, even if the argument is the same primitive value as before.
- Before Svelte 5.63.1, `update` can miss a change of a property inside the argument.
- `update` and `destroy` are called without `this`.
- `use:` skips an action that is `undefined`, but `fromAction` throws an error. The rule can't check this for an imported action, such as one that only exists in development.
- In TypeScript, an action typed as `Action<Element>` may need a second argument (`fromAction(action, () => undefined)`), and the attributes that an action adds to the element are not known anymore.
- TypeScript can also read the argument as a wider type, such as `string` instead of `'top' | 'bottom'`. Then add the return type: `fromAction(tooltip, (): Placement => 'top')`.

The rule only reports, without a suggestion, if:

- the action may be missing, may change, or may need `this`. The rule trusts imported actions, functions declared in the component, and members of a namespace import (`import * as actions`).
- the element has a binding other than `bind:this`.
- the action has an argument or is a member of a namespace import, and the component is not in runes mode. In legacy mode, the attachment would be destroyed and created again each time the argument or the state of the namespace changes.

## :wrench: Options

Nothing.

## :books: Further Reading

- [Svelte - `{@attach ...}`](https://svelte.dev/docs/svelte/@attach)
- [Svelte - `fromAction`](https://svelte.dev/docs/svelte/svelte-attachments#fromAction)
- [Svelte - `action_deprecated`](https://svelte.dev/docs/svelte/compiler-warnings#action_deprecated)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/prefer-attachments.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/prefer-attachments.ts)
