<script>
	let count = 0;
	const handler = () => {};
</script>

<svelte:window on:keydown={handler} />
<button on:click={() => count++} on:my-event="{handler}">{count}</button>
<button on:click|capture={handler} on:click={handler}>b</button>
<svelte:element this="div" on:gotpointercapture={handler} />
