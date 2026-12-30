<script lang="ts">
	import type { ResolvedPathname } from '$app/types';

	let { href, other }: { href?: ResolvedPathname; other?: ResolvedPathname | null } = $props();
</script>

<a href={`${href}?tab=1`}>Open</a>
{#if other !== undefined}
	<a href={`${other}?tab=1`}>Open</a>
{/if}
{#if other !== null}
	<a href={`${other}?tab=1`}>Open</a>
{/if}
