<script>
	import { resolve } from '$app/paths';

	let { cond } = $props();
	const home = resolve('/');
	const links = [{ href: undefined }, { href: resolve('/blog') }];
	const { href: maybe = resolve('/') } = { href: cond ? undefined : resolve('/blog') };
	const { nested: { href: inner } = { href: resolve('/') } } = { nested: undefined };
	const [first = resolve('/')] = [undefined];
</script>

{#each links as { href = home } (href)}
	<a href="{href}?ref=menu">Open</a>
	<a href={href ?? '/fallback'}>Open</a>
{/each}
<a href="{maybe}?ref=menu">Open</a>
<a href="{inner}?ref=menu">Open</a>
<a href="{first}?ref=menu">Open</a>
