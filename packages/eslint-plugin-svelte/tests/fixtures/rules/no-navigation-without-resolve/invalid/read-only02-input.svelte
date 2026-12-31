<script>
	let { profile } = $props();
	const link = $derived(profile ? { href: '/profile' } : { href: '/settings' });
</script>

{#key link}
	<a href={link.href}>Open</a>
{/key}
{@debug link}
