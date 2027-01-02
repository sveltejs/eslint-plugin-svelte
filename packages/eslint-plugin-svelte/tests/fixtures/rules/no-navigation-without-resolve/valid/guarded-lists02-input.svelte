<script>
	import { resolve } from '$app/paths';

	const links = [
		{ url: 'https://svelte.dev', external: true },
		{ url: '#intro', external: false }
	];
</script>

{#each links as link (link.url)}
	<a href={link.external ? link.url : resolve('/docs') + link.url}>Concatenation</a>
	{#if !link.external}
		<a href="{resolve('/docs')}{link.url}">Text</a>
	{/if}
{/each}
{#each links as { url, external } (url)}
	<a href={external ? url : resolve('/docs') + url}>Destructured</a>
{/each}
