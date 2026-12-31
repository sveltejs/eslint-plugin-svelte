<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import { goto } from '$app/navigation';

	type Link = { href: ResolvedPathname };

	let {
		paths,
		links,
		records,
		index
	}: {
		paths: ResolvedPathname[];
		links: Link[];
		records: Record<string, ResolvedPathname>;
		index: number;
	} = $props();
	const [first] = $derived(paths);
	const { home } = $derived(records);
	const link = $derived(links[0]);
	const known = $derived(index ? ['#intro'] : []);
	const items = $derived(index ? [{ href: '#intro' }] : []);

	function visit() {
		const target = known[0];
		if (target) goto(target);
	}
</script>

<!-- Without `noUncheckedIndexedAccess`, the types say that each item exists. -->
<button onclick={() => goto(paths[0] ?? '/test')}>Path</button>
<a href={paths[index] ?? '/test'}>Dynamic index</a>
<a href={records.home ?? '/test'}>Record</a>
<a href={links[0]?.href ?? '/test'}>Property of an item</a>
<a href={link?.href ?? '/test'}>Variable with an item</a>
<a href={first ?? '/test'}>Destructured item</a>
<a href={home ?? '/test'}>Destructured property</a>
<a href="/raw" {...links[0]}>Spread</a>
<button onclick={visit}>Checked item</button>
<a href={items[0].href ?? '/test'}>The code does not expect a missing item</a>
