---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/no-event-directive'
description: 'disallow `on:` directives in favor of event attributes and callback props'
---

# svelte/no-event-directive

> disallow `on:` directives in favor of event attributes and callback props

- :exclamation: <badge text="This rule has not been released yet." vertical="middle" type="error"> **_This rule has not been released yet._** </badge>
- :bulb: Some problems reported by this rule are manually fixable by editor [suggestions](https://eslint.org/docs/developer-guide/working-with-rules#providing-suggestions).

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

The rule gives a suggestion that uses event attributes. Svelte does not allow mixing `on:` directives and event attributes on elements in one component, so one suggestion changes every `on:` directive on elements in the file. It is on the first of them.

Event attributes are not the same as `on:` directives, so check the handlers before you apply the suggestion. Svelte [delegates](https://svelte.dev/docs/svelte/basic-markup#Events-Event-delegation) common events such as `click` and `input`. The handler runs on the root of the app, after the listeners that actions and other libraries add to elements. `stopPropagation()` in such a listener also stops the handler, and events that do not bubble do not reach it.

Some versions of Svelte 5, such as 5.56, do not count attributes such as `onfocuscapture` in their accessibility checks. If you see a new `a11y_mouse_events_have_key_events` or `a11y_click_events_have_key_events` warning, keep the attribute and update Svelte.

There is no suggestion for the elements of a file if one of them has one of these. The message says what to change:

- A forwarded event (`on:click` without a value).
- A modifier other than `capture`. The handler has to do what the modifier does, for example call `event.preventDefault()`.
- `capture` with an event that has no capture attribute in the types of Svelte, such as `on:mouseenter|capture`.
- A custom event such as `on:ready`. An action or your own types may declare `on:ready` but not `onready`.
- A delegated event on an element with a `disabled` attribute, such as `<button {disabled} on:pointerover={handler}>`. While the element is disabled, Svelte does not call the event attribute for events from its child elements.
- A delegated event on `<form>`, such as `<form on:input={handler}>`. If a control of the form has the name or ID `disabled`, Svelte treats the form as disabled.
- `touchstart` or `touchmove`, because their event attributes can add passive listeners.
- An event name that has no equivalent event attribute, such as `on:mycapture` or `on:htmx:afterSwap`. Use [`on`](https://svelte.dev/docs/svelte/svelte-events#on) from `svelte/events` for these and for the `passive` and `nonpassive` modifiers.
- More than one handler for the same event, because an attribute can only be set once. Combine the handlers in one function.
- A spread attribute. It may contain the same event attribute, and Svelte reads the handler when the element renders, not when the event fires.
- A handler that Svelte does not accept or warns about in an attribute, such as `on:click={a, b}`, or `on:click={onclick}` if `onclick` is not declared.
- `load` or `error` on elements such as `<img>`, `<iframe>` or `<script>`. With server-side rendering, Svelte also calls the event attribute for an event that fired before hydration.
- `use:` on the element, if an action or an attachment comes before the handler, or if the element has child elements. The event attribute also receives events that these fire during their setup.
- A binding that can use the same event, such as `<input on:input={handler} bind:value>`, because the handler could run on the other side of the binding. This does not apply to `capture`, `<svelte:window>`, `<svelte:document>` and `<svelte:body>`.
- A custom element, such as `<color-picker on:change={handler}>`. Its types may not declare the event attribute, and its events often do not bubble, so a delegated handler does not receive them.
- `<svelte:element>`, unless `this` is a known HTML tag and the handler is a function in the same file. It reads an event attribute when it renders, not when the event fires.
- An event that is not delegated, such as `on:error`, on an `<audio>` or `<video>` element with a spread attribute, or on `<svelte:element>` that can be one. Svelte does not remove the listener of the event attribute when the element is removed.

Component events have no suggestion either, because the child component has to accept a callback prop.

## :wrench: Options

Nothing.

## :books: Further Reading

- [Svelte - Events](https://svelte.dev/docs/svelte/basic-markup#Events)
- [Svelte 5 migration guide - Event changes](https://svelte.dev/docs/svelte/v5-migration-guide#Event-changes)
- [Svelte - `event_directive_deprecated`](https://svelte.dev/docs/svelte/compiler-warnings#event_directive_deprecated)

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/no-event-directive.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/no-event-directive.ts)
