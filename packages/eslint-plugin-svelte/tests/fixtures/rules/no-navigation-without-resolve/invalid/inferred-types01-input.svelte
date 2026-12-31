<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import { resolve } from '$app/paths';

	let { href, active }: { href?: ResolvedPathname; active: boolean } = $props();
	const url = $derived(href ?? '/test');
	const other = active ? (resolve('/test') as ResolvedPathname) : '/test';
	const list = $state([resolve('/test') as ResolvedPathname, '/test']);
</script>

<a href={url}>Derived</a>
<a href={other}>Constant</a>
<a href={list[1]}>List</a>
