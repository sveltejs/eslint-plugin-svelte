<script>
	import { resolve } from '$app/paths';

	const links = [{ href: resolve('/docs') }, { href: '/backend', rel: 'external' }];
	const flags = [
		{ href: resolve('/docs'), external: false },
		{ href: '/backend', external: true }
	];
</script>

{#each links as link (link.href)}
	<a href={link.href} rel={link.rel}>Go</a>
{/each}
{#each links as { href, rel } (href)}
	<a {href} {rel}>Go</a>
{/each}
{#each flags as link (link.href)}
	<a href={link.href} rel={link.external ? 'external' : undefined}>Go</a>
	<a href={link.href} rel={link.external && 'external'}>Go</a>
{/each}
