<script lang="ts">
	import type { ResolvedPathname } from '$app/types';

	let { href }: { href?: ResolvedPathname } = $props();
	const target: ResolvedPathname | undefined = $derived(href);
</script>

<a href={target ?? '/test'}>Fallback</a>
