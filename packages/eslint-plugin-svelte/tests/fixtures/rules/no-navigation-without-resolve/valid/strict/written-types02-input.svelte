<script lang="ts">
	import type { ResolvedPathname } from '$app/types';

	type Item = { kind: 'link'; href: ResolvedPathname } | { kind: 'heading'; label: string };
	const tuples: [string, ResolvedPathname][] = [['Test', '/test']];
	const items: Item[] = [
		{ kind: 'heading', label: 'Pages' },
		{ kind: 'link', href: '/test' }
	];
	const derived = $derived<[string, ResolvedPathname][]>([['Test', '/test']]);
</script>

{#each tuples as [label, href] (label)}
	<a {href}>{label}</a>
{/each}
{#each items as item (item)}
	{#if item.kind === 'link'}<a href={item.href}>Test</a>{/if}
{/each}
<a href={derived[0][1]}>Test</a>
