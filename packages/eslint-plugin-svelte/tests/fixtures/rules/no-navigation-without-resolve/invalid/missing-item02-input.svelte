<script lang="ts">
	let { show }: { show: boolean } = $props();
	const links = $derived(show ? [{ href: '#intro' }] : []);
	const first = $derived(links[0]);
	const href = $derived(links[0]?.href);
	const texts: string[] = $derived(show ? ['#intro'] : []);
	const text = $derived(texts[0]);
</script>

<a href={links[0]?.href ?? '/test'}>Item</a>
<a href={first?.href ?? '/test'}>Variable with an item</a>
<a href={text ?? '/test'}>Variable with a text</a>
<a href={href ?? '/test'}>Variable with a property</a>
