<script>
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';

	let { id, ok } = $props();

	const about = '/about';
	const paths = { about };
	const { about: renamed } = { about: '/about' };
	let current = $state('/about');
	let derived = $derived(`/blog/${id}`);
	const links = [
		{ href: '/about', label: 'About' },
		{ href: '/blog', label: 'Blog' }
	];
	const menu = $state([{ href: '/about', label: 'About', items: [{ href: '/team' }] }]);

	goto(about);
	goto(paths.about);
	goto(renamed);
	goto(`/blog/${id}`);
	goto('/blog/' + id);
	goto(ok ? resolve('/about') : '/about');
	goto(id ?? '/about');
	goto(ok && '/about');
	goto(resolve('/blog') + '/' + id);
</script>

<a href="/blog/{id}">Mixed</a>
<a href={current}>State</a>
<a href={derived}>Derived</a>
{#if links.length}
	{#each links as link (link.href)}
		<a href={link.href} class:active={link.href === id}>{link.label}</a>
	{/each}
	{#each links as { href, label } (href)}
		<a {href}>{label}</a>
	{/each}
{/if}
{#each menu as link (link.href)}
	<a href={link.href}>{link.label}</a>
	{#each link.items as item (item.href)}
		<a href={item.href}>Item</a>
	{/each}
{/each}
{#each ['/a', '/b'] as href (href)}
	{@const url = href + '?q'}
	<a {href}>Literal list</a>
	<a href={url}>Const tag</a>
{/each}
