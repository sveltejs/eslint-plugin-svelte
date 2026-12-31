<script lang="ts">
	import type { ResolvedPathname } from '$app/types';

	let { page }: { page: string } = $props();
	const derived = $derived(page as ResolvedPathname);
	const state = $state(page as ResolvedPathname);
	const nonNull = $derived((page as ResolvedPathname)!);
	const satisfied = $derived(page satisfies string as ResolvedPathname);
	const links = $derived([{ href: page as ResolvedPathname }]);
</script>

<a href={derived}>Rune around the type</a>
<a href={state}>State</a>
<a href={nonNull}>Non-null</a>
<a href={satisfied}>Two wrappers</a>
{#each links as link}
	<a {...link}>Item</a>
{/each}
