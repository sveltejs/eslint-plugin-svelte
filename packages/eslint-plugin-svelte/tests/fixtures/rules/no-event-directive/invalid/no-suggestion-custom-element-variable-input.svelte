<script>
	const tag = 'color-picker';
	const handler = () => {};
</script>

<button on:click={handler}>a</button>
<svelte:element this={tag} on:change={handler} />
