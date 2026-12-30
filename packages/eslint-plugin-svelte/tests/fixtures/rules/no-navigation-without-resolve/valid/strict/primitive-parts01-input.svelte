<script>
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Link from './Link.svelte';

	const nav = [{ href: resolve('/home'), label: 'Home' }];
	const labels = [{ href: resolve('/home'), label: 'Home' }];
	const patterns = [{ href: resolve('/home'), label: 'Home' }];
	const links = { home: resolve('/home') };
	const { href } = { href: resolve('/home') };
	const [first, second] = [resolve('/home'), 'About'];
	const { nested } = { nested: { href: resolve('/home') } };
	const alias = { href: resolve('/home') };
	const { href: aliased } = alias;

	for (const key in links) track(key);
	let name;
	for (name in links) track(name);
	track(href);
	href.slice(1);
	track(first, second);
	track(nested.href);
	track(aliased);

	const url1 = new URL(resolve('/home'), page.url);
	navigator.clipboard.writeText(url1.href);
	url1.pathname.slice(1);
	goto(url1);

	const url2 = new URL(resolve('/home'), page.url);
	const { pathname } = url2;
	track(pathname);
	goto(url2);

	const url3 = new URL(resolve('/home'), page.url);
	const url4 = url3;
	track(url4.href);
	goto(url3);
</script>

{#each nav as item, index}
	<a href={item.href}>{formatIndex(index)}</a>
{/each}
{#each labels as item}
	<a href={item.href}>{translate(item.label)}</a>
	<Link href={item.href} />
{/each}
{#each patterns as { href: to, label }}
	<a href={to}>{translate(label)} {label.trimStart()}</a>
{/each}
<a href={links.home}>Home</a>
<a {href}>Home</a>
<a href={first}>Home</a>
<a href={nested.href}>Home</a>
<a href={alias.href}>Home</a>
