---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/no-event-directive'
description: 'disallow `on:` directives in favor of event attributes and callback props'
---

# svelte/no-event-directive

> disallow `on:` directives in favor of event attributes and callback props

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>
- :wrench: The `--fix` option on the [command line](https://eslint.org/docs/user-guide/command-line-interface#fixing-problems) can automatically fix some of the problems reported by this rule.

## :book: Rule Details

This rule reports `on:` directives, which are deprecated in Svelte 5. Use event attributes on elements and callback props on components instead.

<!--eslint-skip-->

```svelte
<script>
  /* eslint svelte/no-event-directive: "error" */
  import Foo from './Foo.svelte';
  let { onclick } = $props();
  const handler = () => {};
</script>

<!-- ✓ GOOD -->
<button onclick={handler}>...</button>
<button {onclick}>...</button>
<Foo onchange={handler} />

<!-- ✗ BAD -->
<button on:click={handler}>...</button>
<button on:click>...</button>
<Foo on:change={handler} />
```

Svelte does not allow mixing `on:` directives and event attributes on elements in one component. So the auto-fix only changes elements if every `on:` directive on elements in the file can be fixed.

These are reported but not fixed:

- Component events, because the child component has to accept a callback prop.
- Forwarded events (`on:click` without a value).
- Modifiers other than `capture`.
- `touchstart` and `touchmove`, because their event attributes use passive listeners.
- Event names that have no equivalent event attribute, such as `on:mycapture` or `on:htmx:afterSwap`. Use [`on`](https://svelte.dev/docs/svelte/svelte-events#on) from `svelte/events` for these and for the `passive` and `nonpassive` modifiers.
- Elements with spread attributes, or with more than one handler for the same event.
- All elements in the file, if an ESLint comment disables this rule for a directive on one of them.

## :wrench: Options

Nothing.

## :books: Further Reading

- [Svelte - Events](https://svelte.dev/docs/svelte/basic-markup#Events)
- [Svelte 5 migration guide - Event changes](https://svelte.dev/docs/svelte/v5-migration-guide#Event-changes)
- [Svelte - `event_directive_deprecated`](https://svelte.dev/docs/svelte/compiler-warnings#event_directive_deprecated)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/no-event-directive.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/no-event-directive.ts)
