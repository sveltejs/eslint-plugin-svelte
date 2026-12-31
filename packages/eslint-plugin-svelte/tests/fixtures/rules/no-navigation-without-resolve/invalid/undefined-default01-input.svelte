<script>
	let { active } = $props();
	const links = $derived([{ href: active ? '/home' : undefined }]);
	const missing = [{ href: undefined }];
</script>

{#each links as { href = '/test' } (href)}
	<a {href}>One value</a>
{/each}
{#each missing as { href = '/test' } (href)}
	<a {href}>Undefined</a>
{/each}
