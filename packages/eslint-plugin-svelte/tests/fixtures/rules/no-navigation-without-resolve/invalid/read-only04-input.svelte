<script>
	const sections = [{}, { items: [{ href: '/about' }] }];
	const links = [{ href: '/home' }, { href: '/a' }];
</script>

{#each sections as { items = [] }}
	{#each items as item}
		<a href={item.href}>Default value</a>
	{/each}
{/each}
{#each links as link, i (link.href)}
	<a href={link.href} data-next={links[i + 1]?.href}>Dynamic index</a>
{/each}
