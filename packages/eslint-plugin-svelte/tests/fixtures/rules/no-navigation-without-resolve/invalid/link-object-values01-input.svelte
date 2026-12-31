<script>
	import { resolve } from '$app/paths';

	let { key, admin, extra } = $props();
	const defaults = { home: '/home', about: '/about' };
	const routes = { ...defaults, home: resolve('/home') };
	const maybe = { home: resolve('/home'), ...(admin && { home: '/admin' }) };
	const mixed = { home: '/home', ...extra };
	const nav = { home: { href: undefined } };
</script>

{#each Object.values(routes) as href (href)}
	<a {href}>Home</a>
{/each}
{#each Object.values(maybe) as href (href)}
	<a {href}>Home</a>
{/each}
{#each Object.values(mixed) as href (href)}
	<a {href}>Home</a>
{/each}
{#each Object.values(nav) as { href = '/fallback' } (href)}
	<a {href}>Home</a>
{/each}
<a href={routes[key]}>Home</a>
<a href={maybe.home}>Home</a>
