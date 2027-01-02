<script lang="ts">
	import type { ResolvedPathname } from '$app/types';

	let { href }: { href?: ResolvedPathname } = $props();
	const nav = $derived({ href: href ?? '/test' });
	const { href: target } = $derived(nav);
</script>

<a href={nav.href}>Direct</a>
<a href={target}>Destructured</a>
