<script>
	let { handler } = $props();
</script>

<svelte:element this={'button'} on:click={handler}>Click</svelte:element>
