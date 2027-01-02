<script>
	export let active;

	const link = { href: active ? 'https://svelte.dev' : '/raw' };
	const links = [{ href: active ? 'https://svelte.dev' : '/raw' }];
	const { href } = link;
</script>

{#if active}
	<a {...link}>Spread</a>
	<a {...{ href: active ? '#intro' : '/raw' }}>Inline spread</a>
	<a href={link.href}>Property</a>
	<a href={links[0].href}>Item</a>
	<a {href}>Destructured</a>
	{#each links as item}
		<a href={item.href}>Each</a>
		<a {...item}>Each spread</a>
	{/each}
{/if}
