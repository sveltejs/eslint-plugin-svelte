<script lang="ts">
	import type { ResolvedPathname } from '$app/types';
	import { resolve } from '$app/paths';

	let { target, path }: { target: `search?q=${string}`; path: ResolvedPathname } = $props();
	let search: ResolvedPathname = $state(resolve('/test?sort=name'));

	function recent() {
		search = resolve('/test?sort=date');
	}
</script>

<button onclick={recent}>Recent</button>
<a href={resolve(target) + '&page=2'}>Argument</a>
<a href={path + '&page=2'}>Prop</a>
<a href={search + '&page=2'}>Reassigned</a>
