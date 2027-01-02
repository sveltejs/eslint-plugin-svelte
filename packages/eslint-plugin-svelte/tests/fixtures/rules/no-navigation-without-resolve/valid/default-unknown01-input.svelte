<script>
	import { resolve } from '$app/paths';

	const nav = { home: { href: resolve('/home') } };
</script>

{#each Object.values(nav) as { href = '/fallback' } (href)}
	<a {href}>The default is not used</a>
{/each}
