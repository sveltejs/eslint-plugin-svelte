<script>
	import { resolve } from '$app/paths';

	let { tab, empty } = $props();
	const some = [{ href: '#docs' }, {}];
	const site = empty ? '' : 'https://svelte.dev';
</script>

<a href={resolve(tab ? 'search?tab=1' : 'search') + '/details'}>Only one has a query</a>
<a href="{site ?? 'https://svelte.dev'}/docs">Empty string before ??</a>
{#each some as link (link)}
	<a href={link.href ?? '/home'}>No property</a>
{/each}
