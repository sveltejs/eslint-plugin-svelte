<script lang="ts">
	import type { ResolvedPathname } from '$app/types';

	let { paths, links }: { paths: ResolvedPathname[]; links: { href: ResolvedPathname }[] } =
		$props();
	const [first] = $derived(paths);
</script>

<a href={paths[0] ?? '/test'}>Item</a>
<a href={links[0]?.href ?? '/test'}>Property of an item</a>
<a href={first ?? '/test'}>Destructured item</a>
