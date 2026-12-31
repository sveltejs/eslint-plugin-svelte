<script lang="ts">
	type Destination = { href: '/home' | '/about' };
	let { data, links }: { data: Destination; links: Destination[] } = $props();
	const link = $derived(data);
</script>

<a href={link.href}>Go</a>
{#each links as item (item.href)}
	<a href={item.href}>Go</a>
{/each}
{#each links as { href } (href)}
	<a {href}>Go</a>
{/each}
