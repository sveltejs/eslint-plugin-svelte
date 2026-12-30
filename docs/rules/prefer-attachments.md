---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/prefer-attachments'
description: 'require attachments (`{@attach}`) instead of actions (`use:`)'
---

# svelte/prefer-attachments

> require attachments (`{@attach}`) instead of actions (`use:`)

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>
- :wrench: The `--fix` option on the [command line](https://eslint.org/docs/user-guide/command-line-interface#fixing-problems) can automatically fix some of the problems reported by this rule.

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

The auto-fix wraps the action with `fromAction` and adds the import.

The rule only reports, without an auto-fix, if the action may be missing, may change, or may need `this`. The auto-fix handles imported actions, functions declared in the component, and members of a namespace import (`import * as actions`).

An action with an argument is only fixed in runes mode. In legacy mode, the attachment would be destroyed and created again each time the argument changes, instead of calling `update`.

## :wrench: Options

Nothing.

## :books: Further Reading

- [Svelte - `{@attach ...}`](https://svelte.dev/docs/svelte/@attach)
- [Svelte - `fromAction`](https://svelte.dev/docs/svelte/svelte-attachments#fromAction)
- [Svelte - `action_deprecated`](https://svelte.dev/docs/svelte/compiler-warnings#action_deprecated)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/prefer-attachments.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/prefer-attachments.ts)
