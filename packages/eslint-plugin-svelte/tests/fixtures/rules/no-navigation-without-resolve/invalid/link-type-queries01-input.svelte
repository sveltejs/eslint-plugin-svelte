<script lang="ts">
	const links = [{ href: '/home' }] as const;
	const paths = { home: '/home' };
	type Link = (typeof links)[number];
	type Home = typeof paths.home;
	const typed: Partial<typeof paths> = {};
</script>

{#each links as item (item.href)}
	<a href={item.href}>Home</a>
{/each}
<a href={paths.home}>Home {typed.home}</a>
