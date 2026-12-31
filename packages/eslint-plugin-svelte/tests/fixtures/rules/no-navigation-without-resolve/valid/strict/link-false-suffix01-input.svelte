<script lang="ts">
	import { resolve } from '$app/paths';

	let { typed, text }: { typed: boolean; text: string } = $props();
	const show = false;
</script>

<a href="{resolve('/settings')}{text && '?tab=team'}">Settings</a>
<a href="{resolve('/settings')}{typed ? '?tab=team' : ''}">Settings</a>
<a href="{resolve('/settings')}{show || '?tab=team'}">Settings</a>
<a href={show && resolve('/settings')}>Settings</a>
<a href={typed && resolve('/settings')}>Settings</a>
