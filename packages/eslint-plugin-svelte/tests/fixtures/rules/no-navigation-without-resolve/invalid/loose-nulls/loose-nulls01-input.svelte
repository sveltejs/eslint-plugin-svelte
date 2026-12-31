<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';

	let { path, count }: { path: ResolvedPathname; count: number } = $props();

	function visit(show: boolean) {
		const href = show ? '#top' : null;
		goto(href ?? '/test');
		goto(href);
		goto(path);
	}
</script>

<button onclick={() => visit(false)}>Go</button>
<a href={path ?? '/test'}>Item</a>
<a href={resolve('/test') + (count && '?page=' + count)}>It can end with 0</a>
