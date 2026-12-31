---
pageClass: 'rule-details'
sidebarDepth: 0
title: 'svelte/no-navigation-without-resolve'
description: 'disallow internal navigation (links, `goto()`, `pushState()`, `replaceState()`) without a `resolve()`'
since: 'v3.12.0'
---

# svelte/no-navigation-without-resolve

> disallow internal navigation (links, `goto()`, `pushState()`, `replaceState()`) without a `resolve()`

- :gear: This rule is included in `"plugin:svelte/recommended"`.

This rule also runs on SvelteKit 3. Use `resolve()` from `$app/paths` for internal navigation. SvelteKit 3 removed the `base` export, so the deprecated `no-navigation-without-base` and `no-goto-without-base` rules do not run on Kit 3. See the [official migration guide](https://svelte.dev/docs/kit/migrating-to-sveltekit-3#app-paths).

## :book: Rule Details

This rule reports the `href` of `<a>` and the URL of `goto()`, `pushState()` and `replaceState()` when the URL is known to skip `resolve()` from `$app/paths`. `resolve()` adds the [base path](https://svelte.dev/docs/kit/configuration#paths) and checks the route with TypeScript.

It reports:

- A URL that starts with `/`, like `/about` or `` `/blog/${slug}` ``. Use `resolve()`, or `asset()` for a file in `static`.
- A path after `resolve()`, like `resolve('/blog') + '/' + slug`. Use `resolve('/blog/[slug]', { slug })` instead. A query (`?page=2`) or a hash (`#top`) can follow `resolve()`.
- A call of a function that is `resolve()` or `asset()` only in some cases, like `const link = condition ? resolve : other` or `let link = resolve; link = other`. A function from a parameter or a prop is unknown.

A link with `rel="external"` is not checked. `data-sveltekit-reload` does not exempt a link.

The rule only reports what the code clearly shows. It follows:

- literals, and the start of template literals and concatenations
- each branch of `? :`, `&&`, `||` and `??`
- variables that are never reassigned, also with `$state()` and `$derived()`
- items of array and object literals that the file only reads, also in `{#each}` and `<a {...attrs}>`

With type information, a value that is declared as `ResolvedPathname` from `$app/types` counts as resolved where it is used. `satisfies` does not change the type of a value, so it has no effect. The type of an array item, like `paths[0]` or the `path` of `for (const path of paths)`, counts as declared even if TypeScript inferred it. With type information, the rule trusts the types: without `noUncheckedIndexedAccess`, an array item like `links[0]` is never missing, so the `'/path'` of `links[0] ?? '/path'` is only checked if the code shows that the item can be missing. For a path without a route, you can write `'/path' as ResolvedPathname`.

Everything else is unknown, for example props, `data`, parameters of functions and snippets, function results and reassigned variables. An array or an object is unknown as a whole if the file does more than read it, for example if it is changed, passed to a function or a component, or used with a method like `map()`. `console.log()`, `JSON.stringify()`, `$inspect()`, `$state.snapshot()` and attributes like `title` of HTML elements only read it. The items of a copy like `[...links]` are unknown, and a change of the copy also makes `links` unknown. A link is also unknown if its `rel` is unknown or if a spread attribute with unknown content can set it. If only some of the possible values of a property, of a list, of a spread or of a combined text are wrong, they are all unknown, wherever they are used. For example, `link.href` is unknown for `[{ href: '/about' }, { href: 'https://svelte.dev' }]`, and so is the `href` of `{...active && { href: '/about' }}`. The rule does not report unknown values, unless the `strict` option is on. In a link, the falsy values of an unknown left side of `&&`, like `active && resolve('/path')`, are not checked, also with `strict`. If a possible argument of `resolve()` has a query or a hash, any text can follow the result. If it is not known whether a resolved path has a query, only a text that starts with `/` is reported after it.

<!--eslint-skip-->

```svelte
<!-- ✓ GOOD -->
<script>
  /* eslint svelte/no-navigation-without-resolve: "error" */

  import { goto, pushState, replaceState } from '$app/navigation';
  import { asset, resolve } from '$app/paths';

  let { data } = $props();

  goto(resolve('/foo/'));
  pushState(resolve('/foo/'), {});
  replaceState(resolve('/foo/'), {});

  // queries and fragments
  goto(resolve('/foo/') + '?page=2');
  goto(`${resolve('/foo/')}#section`);
  goto(resolve('/foo/') + (searchParams.size ? `?${searchParams}` : ''));
  goto('?page=2');
  replaceState('#top', {});

  // shallow routing
  goto('', { state: {}, shallow: true });
  goto('', { state: {}, shallow: true, replace: true });
  pushState('', {});
  replaceState('', {});

  // unknown: reported only with `strict`
  goto(data.url);
</script>

<a href={resolve('/foo/')}>Click me!</a>
<a href="{resolve('/foo/')}?page=2">Click me!</a>
<!-- SvelteKit 2 -->
<a href={asset('/manual.pdf')}>Click me!</a>
<!-- SvelteKit 3 -->
<a href={asset('manual.pdf')}>Click me!</a>
<a href="?page=2">Click me!</a>
<a href="https://svelte.dev">Click me!</a>
<a href={someURL} rel="external">Click me!</a>
<a href={someURL} rel={`external nofollow`}>Click me!</a>
<a href="#top">Click me!</a>
```

```svelte
<!-- ✗ BAD -->
<script>
  /* eslint svelte/no-navigation-without-resolve: "error" */

  import { goto, pushState, replaceState } from '$app/navigation';
  import { resolve } from '$app/paths';

  goto('/foo');
  goto('/foo' + resolve('/bar'));
  goto(resolve('/foo') + '/bar');
  goto(resolve('/foo') + '/bar?page=2');
  goto(`/foo?${searchParams}`);

  pushState('/foo', {});
  replaceState('/foo', {});

  const links = [{ href: '/foo' }, { href: '/bar' }];
</script>

<a href="/foo">Click me!</a>
<a href={'/foo'}>Click me!</a>
<a href="/foo" data-sveltekit-reload>Click me!</a>
<a href="/foo" rel="external-suffix">Click me!</a>
{#each links as link (link.href)}
  <a href={link.href}>Click me!</a>
{/each}
```

## :wrench: Options

```json
{
  "svelte/no-navigation-without-resolve": [
    "error",
    {
      "ignoreGoto": false,
      "ignoreLinks": false,
      "ignorePushState": false,
      "ignoreReplaceState": false,
      "strict": false
    }
  ]
}
```

- `ignoreGoto` ... Whether to ignore all `goto()` calls. Default `false`.
- `ignoreLinks` ... Whether to ignore all `<a>` tags. Default `false`.
- `ignorePushState` ... Whether to ignore all `pushState()` calls. Default `false`.
- `ignoreReplaceState` ... Whether to ignore all `replaceState()` calls. Default `false`.
- `strict` ... Whether to also report URLs that the rule cannot verify: unknown values, null and undefined in `goto()`, `pushState()` and `replaceState()`, relative URLs (like `about`), and absolute URLs in the same functions. Default `false`.

## :books: Further Reading

- [`resolve()` documentation](https://svelte.dev/docs/kit/$app-paths#resolve)
- [Shallow routing](https://svelte.dev/docs/kit/shallow-routing)
- [`goto()` documentation](https://svelte.dev/docs/kit/$app-navigation#goto)
- [`pushState()` documentation](https://svelte.dev/docs/kit/$app-navigation#pushState)
- [`replaceState()` documentation](https://svelte.dev/docs/kit/$app-navigation#replaceState)

## :rocket: Version

This rule was introduced in eslint-plugin-svelte v3.12.0

## :mag: Implementation

- [Rule source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/src/rules/no-navigation-without-resolve.ts)
- [Test source](https://github.com/sveltejs/eslint-plugin-svelte/blob/main/packages/eslint-plugin-svelte/tests/src/rules/no-navigation-without-resolve.ts)
