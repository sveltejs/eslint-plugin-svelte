<script lang="ts">
	let { selected, format } = $props();
	const links = [{ href: '/home' }];
	const mixed = [{ href: '/about' }, { href: 'https://example.org' }, {}];
	const attrs = { href: '/about' };
	const menu = { items: [{ href: '/team' }] };
	type Item = (typeof menu.items)[number];
	const pages = { home: '/home', help: '/help' };
	for (const key in pages) console.log(key);
</script>

{#if links.includes(selected)}<p>{format(links.length)}</p>{/if}
{#each links as link (link.href)}
	<a href={link.href} class={format(link.href)}>Methods and texts</a>
{/each}
{#each mixed as link (link)}
	<a href={link.href ?? '#'}>Fallback</a>
{/each}
<a {...attrs}>Only a spread</a>
{#each menu.items as item (item.href)}
	<a href={item.href}>Type query</a>
{/each}
<a href={pages.home}>Keys</a>
