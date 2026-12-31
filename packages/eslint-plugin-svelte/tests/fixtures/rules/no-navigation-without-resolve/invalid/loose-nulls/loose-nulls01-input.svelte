<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import { goto } from '$app/navigation';

	let { path }: { path: ResolvedPathname } = $props();

	function visit(show: boolean) {
		const href = show ? '#top' : null;
		goto(href ?? '/test');
		goto(href);
		goto(path);
	}
</script>

<button onclick={() => visit(false)}>Go</button>
<a href={path ?? '/test'}>Item</a>
