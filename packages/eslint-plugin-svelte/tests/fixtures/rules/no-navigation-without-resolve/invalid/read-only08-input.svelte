<script>
	let { metadata } = $props();
	const link = $derived({ ...metadata, href: '/home' });
	const links = $derived([{ ...metadata, href: '/home' }]);
</script>

<a title={link.title} href={link.href}>Attribute</a>
{#each links as { title, href } (href)}
	<a {title} {href}>Shorthand</a>
{/each}
