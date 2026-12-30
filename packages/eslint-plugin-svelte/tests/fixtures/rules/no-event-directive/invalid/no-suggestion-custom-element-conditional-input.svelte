<script>
	export let picker;
	const handler = () => {};
</script>

<svelte:element this={picker ? 'color-picker' : 'input'} on:change={handler} />
