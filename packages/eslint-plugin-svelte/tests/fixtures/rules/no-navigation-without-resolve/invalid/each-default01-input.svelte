<script>
	const links = [{ href: '/home', label: 'Home' }, { href: '/other' }];
</script>

{#each links as { href, label = 'Other' } (href)}
	<a {href} title={label}>{label}</a>
{/each}
