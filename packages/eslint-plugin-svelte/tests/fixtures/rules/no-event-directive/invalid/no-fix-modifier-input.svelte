<script>
	const handler = () => {};
</script>

<button on:click={handler}>a</button>
<button on:click|preventDefault={handler}>b</button>
<svelte:window on:keydown={handler} on:keyup|once={handler} />
