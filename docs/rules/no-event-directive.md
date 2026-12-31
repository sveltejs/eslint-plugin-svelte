---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/no-event-directive'
description: 'disallow `on:` directives in favor of event attributes and callback props'
---

# svelte/no-event-directive

> disallow `on:` directives in favor of event attributes and callback props

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>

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

The rule does not fix the code, because event attributes do not always behave like `on:` directives. For example, Svelte [delegates](https://svelte.dev/docs/svelte/basic-markup#Events-Event-delegation) common events, so handlers can run in a different order. See the [migration guide](https://svelte.dev/docs/svelte/v5-migration-guide#Event-changes) for how to replace modifiers, forwarded events and component events. If you need the `passive` or `nonpassive` modifier, use [`on`](https://svelte.dev/docs/svelte/svelte-events#on) from `svelte/events`.

## :wrench: Options

Nothing.

## :books: Further Reading

- [Svelte - Events](https://svelte.dev/docs/svelte/basic-markup#Events)
- [Svelte 5 migration guide - Event changes](https://svelte.dev/docs/svelte/v5-migration-guide#Event-changes)
- [Svelte - `event_directive_deprecated`](https://svelte.dev/docs/svelte/compiler-warnings#event_directive_deprecated)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/no-event-directive.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/no-event-directive.ts)
