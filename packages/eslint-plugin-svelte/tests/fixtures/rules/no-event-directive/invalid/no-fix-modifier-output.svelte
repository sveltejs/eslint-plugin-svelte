<script>
	const handler = () => {};
</script>

<button on:click={handler}>a</button>
<button on:click|preventDefault={handler}>b</button>
<svelte:window onkeydown={handler} on:keyup|once={handler} />
