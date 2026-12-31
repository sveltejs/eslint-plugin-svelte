<script>
	let { locale } = $props();
	const links = [{ href: '/test', labels: { en: 'Open', fr: 'Ouvrir' } }];
</script>

{#each links as item (item.href)}
	<a href={item.href} title={item.labels[locale]}>Open</a>
{/each}
