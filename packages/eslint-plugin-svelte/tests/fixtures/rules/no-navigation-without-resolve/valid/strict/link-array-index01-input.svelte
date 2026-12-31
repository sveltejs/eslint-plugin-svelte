<script>
	import { resolve } from '$app/paths';

	const links = [resolve('/home'), '/backend'];
	const items = [{ href: resolve('/home') }, { href: '/backend' }];
	const last = -2;
	const { length } = links;
</script>

<a href={links[0]}>Home</a>
<a href={links.at(0)}>Home</a>
<a href={links.at(-2) ?? '/fallback'}>Home</a>
<a href={links.at(last)}>Home</a>
<a href={items.at(0).href}>Home</a>
<a href={items.slice(0, 1)[0].href}>Home</a>
<a href={items.slice(-2, -1).at(0).href}>Home</a>
<a href={items.toReversed().at(-1).href}>Home</a>
<a href={[...items, '/backend'][0].href}>Home</a>
{#each links.slice(0, 1) as href (href)}
	<a {href}>Home</a>
{/each}
{#each items.slice(0, -1) as { href } (href)}
	<a {href}>{length}</a>
{/each}
