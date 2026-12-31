<script>
	import A from './A.svelte';
	let { X, item } = $props();
</script>

<svelte:component this={A} />
<svelte:component this={X} />
<svelte:component this={item.View} />
