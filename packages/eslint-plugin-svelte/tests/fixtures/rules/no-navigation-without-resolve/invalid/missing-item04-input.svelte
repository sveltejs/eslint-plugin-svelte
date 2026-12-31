<script lang="ts">
	import type { ResolvedPathname } from '$app/types';

	let {
		paths,
		urls,
		links,
		index
	}: {
		paths: ResolvedPathname[];
		urls: Record<string, string>;
		links: { href: ResolvedPathname }[];
		index: number;
	} = $props();
</script>

<a href={paths[0] ?? '/test'}>Path</a>
<a href={paths[index] ?? '/test'}>Dynamic index</a>
<a href={urls.home ?? '/test'}>Record</a>
<a href={links[0]?.href ?? '/test'}>Property of an item</a>
