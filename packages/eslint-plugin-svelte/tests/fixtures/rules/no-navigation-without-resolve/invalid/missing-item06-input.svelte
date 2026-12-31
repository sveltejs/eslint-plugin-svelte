<script lang="ts">
	import type { ResolvedPathname } from '$app/types';

	let { paths, records }: { paths: ResolvedPathname[]; records: Record<string, ResolvedPathname> } =
		$props();
	const [first] = $derived(paths);
	const { home } = $derived(records);
</script>

<a href={first ?? '/test'}>Item</a>
<a href={home ?? '/test'}>Property of a record</a>
