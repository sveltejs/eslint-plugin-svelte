<script>
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { localizeHref } from './runtime.js';
	import { change } from './change.js';

	let { data, args, href = '/default' } = $props();

	const links = $state([{ href: '/a', kind: 'external' }]);
	links.push(data.link);
	const passed = [{ href: '/a' }];
	change(passed);
	const alias = [{ href: '/a' }];
	const [first] = alias;
	first.href = data.href;
	const bound = $state([{ href: '/a' }]);
	const nested = { home: { href: '/a' } };
	const { ...rest } = nested;
	rest.home.href = data.href;
	const routes = { ...data.routes, home: '/a' };
	const list = [...data.list, '/a'];
	let changed = '/a';
	changed = data.href;

	goto(...args);
	goto(href);
	goto(changed);
	goto('about');
	goto('https://svelte.dev');
	goto(page.url);
	goto(new URL('/blog', data.site));
	goto(resolve('/a') + new URL(resolve('/a') + '?q', page.url).search);
	goto(resolve('/a') + data.query);
</script>

<a href={data.href}>Data</a>
<a href={localizeHref('/blog')}>Localized</a>
<a href="{page.url.origin}{resolve('/a')}">Origin</a>
<a href={first.href}>First</a>
<a href={nested.home.href}>Nested</a>
<a href={routes[data.key]}>Key</a>
<a href={list[0]}>Spread</a>
<a href={list.at(-1)}>Last</a>
{#each links.filter(Boolean) as link (link)}
	<a href={link.href}>Filtered</a>
{/each}
{#each links as link (link)}
	<a href={link.href}>Changed</a>
{/each}
{#each passed as link (link)}
	<a href={link.href}>Passed</a>
{/each}
{#each bound as link (link)}
	<input bind:value={link.href} />
	<a href={link.href}>Bound</a>
{/each}
