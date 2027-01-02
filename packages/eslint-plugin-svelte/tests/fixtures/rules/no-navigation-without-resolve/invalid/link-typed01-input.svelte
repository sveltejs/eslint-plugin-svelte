<script lang="ts">
	import { resolve } from '$app/paths';
	import type { ResolvedPathname } from '$app/types';

	let { ok, href }: { ok: boolean; href: ResolvedPathname } = $props();
</script>

<a href={ok ? resolve('/test') : '/test'}>One branch</a>
<a href={ok ? href : '/test'}>One branch</a>
<a href={resolve('/test?q=kit') + '&page=2'}>Query</a>
<a {href}>Typed</a>
