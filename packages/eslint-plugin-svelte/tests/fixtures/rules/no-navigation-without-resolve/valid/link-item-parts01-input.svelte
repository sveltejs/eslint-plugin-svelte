<script>
	import { resolve } from '$app/paths';

	const links = [
		{ base: 'https://svelte.dev', suffix: '/docs' },
		{ base: resolve('/home'), suffix: '#team' }
	];
	const parts = [
		{ origin: 'https://svelte.dev', path: '/docs' },
		{ origin: '', path: '#top' }
	];
</script>

{#each links as link (link.base)}
	<a href={link.base + link.suffix}>Go</a>
{/each}
{#each parts as { origin, path } (path)}
	<a href="{origin}{path}">Go</a>
	<a href={`${origin}${path}`}>Go</a>
{/each}
