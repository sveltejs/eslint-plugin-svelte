<script lang="ts">
	import { goto } from '$app/navigation';
	import type { ResolvedPathname } from '$app/types';

	let { href, other }: { href?: ResolvedPathname; other: ResolvedPathname | null } = $props();
	const known = other ? other : undefined;

	export function go(to?: ResolvedPathname | null) {
		if (to) goto(to + '?tab=1');
		if (!to) return;
		goto(`${to}#top`);
	}
</script>

{#if href}
	<a href={`${href}?tab=1`}>Open</a>
{/if}
{#if other !== null}
	<a href={`${other}?tab=1`}>Open</a>
{/if}
{#if known}
	<a href={`${known}?tab=1`}>Open</a>
{/if}
