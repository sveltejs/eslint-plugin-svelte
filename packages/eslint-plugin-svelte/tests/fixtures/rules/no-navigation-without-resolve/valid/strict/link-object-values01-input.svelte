<script>
	import { resolve } from '$app/paths';

	let { key } = $props();
	const nav = { home: { href: resolve('/home') } };
	const defaults = { home: '/home', about: '/about' };
	const routes = { ...defaults, home: resolve('/home'), about: resolve('/about') };
	const again = { home: '/home', ...routes };
</script>

{#each Object.values(nav) as { href = '/fallback' } (href)}
	<a {href}>Home</a>
{/each}
{#each Object.values(routes) as href (href)}
	<a {href}>Home</a>
{/each}
{#each Object.values(again) as href (href)}
	<a {href}>Home</a>
{/each}
<a href={routes[key]}>Home</a>
