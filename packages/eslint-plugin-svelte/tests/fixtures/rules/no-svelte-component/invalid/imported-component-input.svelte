<script>
	import A from './A.svelte';
	let { count } = $props();
</script>

<svelte:component this={A} {count} />
