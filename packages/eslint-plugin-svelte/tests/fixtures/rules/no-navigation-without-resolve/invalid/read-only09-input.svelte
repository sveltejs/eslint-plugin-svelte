<script>
	const links = [{ href: '/test', label: () => 'Home' }];
</script>

{#each links as { href, label } (href)}
	<a {href}>{label()}</a>
{/each}
