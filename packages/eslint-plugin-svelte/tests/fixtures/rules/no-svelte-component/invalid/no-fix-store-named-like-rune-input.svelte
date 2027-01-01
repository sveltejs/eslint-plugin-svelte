<script>
	import { writable } from 'svelte/store';
	let { title } = $props();
	const state = writable(() => null);
	const derived = writable({ by: () => null });
	const View = $state();
	const Other = $derived.by();
</script>

<svelte:component this={View} {title} />
<svelte:component this={Other} {title} />
