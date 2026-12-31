<script lang="ts">
	import { resolve } from '$app/paths';

	let { section, count, active }: { section?: string; count: number; active: boolean } = $props();
</script>

<a href={section && resolve('/test') + '#' + section}>String</a>
<a href={count && resolve('/test')}>Number</a>
<a href={active && resolve('/test')}>Boolean</a>
