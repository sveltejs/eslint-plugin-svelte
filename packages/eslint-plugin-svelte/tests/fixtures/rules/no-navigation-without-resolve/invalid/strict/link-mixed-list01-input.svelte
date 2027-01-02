<script>
	import { resolve } from '$app/paths';

	const links = [
		{ href: '/about', external: false },
		{ href: 'https://svelte.dev', external: true }
	];
</script>

{#each links as link (link.href)}
	<a href={link.external ? link.href : resolve(link.href)}>Conditional</a>
	{#if link.external}
		<a href={link.href}>External</a>
	{:else}
		<a href={resolve(link.href)}>Internal</a>
	{/if}
{/each}
