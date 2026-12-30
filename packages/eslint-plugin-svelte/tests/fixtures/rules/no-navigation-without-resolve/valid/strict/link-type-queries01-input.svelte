<script lang="ts">
	import { resolve } from '$app/paths';
	const links = [{ href: resolve('/home') }] as const;
	const paths = { home: resolve('/home') };
	type Link = (typeof links)[number];
	type Home = typeof paths.home;
	const typed: Partial<typeof paths> = {};
</script>

{#each links as item (item.href)}
	<a href={item.href}>Home</a>
{/each}
<a href={paths.home}>Home {typed.home}</a>
