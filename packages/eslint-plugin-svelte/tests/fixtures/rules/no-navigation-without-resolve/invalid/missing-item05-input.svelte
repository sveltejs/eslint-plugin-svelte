<script lang="ts">
	export let links: { href: string }[];
	export let index: number;

	const first = links[0];
	const known = [{ href: '#intro' }, { href: '#usage' }];
</script>

<a href={first?.href ?? '/test'}>Variable with an unknown item</a>
<a href={known[index]?.href ?? '/test'}>Dynamic index of a known list</a>
<a href={known[0]?.href ?? '/test'}>This item exists</a>
