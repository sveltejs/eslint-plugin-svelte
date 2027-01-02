<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';

	function visit(ready: boolean) {
		const to = ready ? (resolve('/test') as ResolvedPathname) : undefined;
		if (to) goto(to);
		const other = ready && (resolve('/test') as ResolvedPathname);
		if (other) goto(other);
	}
</script>

<button onclick={() => visit(true)}>Go</button>
