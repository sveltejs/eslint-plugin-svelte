<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import { resolve } from '$app/paths';

	let { show, query, extra }: { show: boolean; query?: string; extra?: ResolvedPathname | null } =
		$props();
	const path = $derived(show ? '/test' : undefined);
</script>

<a href={path ? resolve(path) : path}>Undefined here</a>
<a href={extra ? extra : extra}>A nullable prop</a>
<a href="{resolve('/test')}{query && '?q=' + query}">An optional text</a>
