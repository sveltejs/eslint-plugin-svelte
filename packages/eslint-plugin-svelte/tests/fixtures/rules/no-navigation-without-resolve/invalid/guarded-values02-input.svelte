<script>
	import { resolve } from '$app/paths';

	const links = [
		{ url: '/one', external: true },
		{ url: '/two', external: false }
	];
</script>

{#each links as link (link.url)}
	<a href={link.external ? link.url : resolve('/docs') + link.url}>All items are wrong</a>
{/each}
