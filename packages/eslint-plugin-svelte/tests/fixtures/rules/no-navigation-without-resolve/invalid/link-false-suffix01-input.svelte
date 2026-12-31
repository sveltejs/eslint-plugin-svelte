<script lang="ts">
	import { resolve } from '$app/paths';

	let { typed, count }: { typed: boolean; count: 0 | 1 } = $props();
	const show = false;
	const compared = $derived(count > 0);
</script>

<!-- Svelte writes `false` and `0`. -->
<a href="{resolve('/settings')}{show && '?tab=team'}">Settings</a>
<a href="{resolve('/settings')}{typed && '?tab=team'}">Settings</a>
<a href="{resolve('/settings')}{compared && '?tab=team'}">Settings</a>
<a href="{resolve('/settings')}{!typed && '?tab=team'}">Settings</a>
<a href={resolve('/settings') + (show && '?tab=team')}>Settings</a>
