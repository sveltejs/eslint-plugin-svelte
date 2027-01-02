<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';

	const href: ResolvedPathname = '/test';
	const table: { href: ResolvedPathname } = { href: '/test' };
	const list: { href: ResolvedPathname }[] = [{ href: '/test' }];
	const { href: part }: { href: ResolvedPathname } = { href: '/test' };
	const current: ResolvedPathname = resolve('/test?q=kit');
	goto(href);
	goto(part);
</script>

<a href={table.href}>Property</a>
<a href={current + '&page=2'}>Query</a>
{#each list as item (item.href)}
	<a href={item.href}>Item</a>
{/each}
