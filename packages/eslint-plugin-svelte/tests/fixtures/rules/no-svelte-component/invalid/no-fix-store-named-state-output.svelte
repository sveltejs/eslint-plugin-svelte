<script>
	import { writable } from 'svelte/store';
	const state = writable(0);
	export let item;
</script>

<svelte:component this={item.view} n={$state} />
