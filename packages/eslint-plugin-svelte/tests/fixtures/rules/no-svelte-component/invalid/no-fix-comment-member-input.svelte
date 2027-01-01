<script>
	let { item } = $props();
</script>

<svelte:component this={item. /* supplied by the plugin */ View} />
<svelte:component
	this={item
		// @ts-expect-error -- supplied by the plugin
		.View}
/>
