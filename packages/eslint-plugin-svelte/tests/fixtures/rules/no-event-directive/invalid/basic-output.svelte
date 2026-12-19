<script>
	let count = 0;
	const handler = () => {};
</script>

<svelte:window onkeydown={handler} />
<button onclick={() => count++} onmy-event="{handler}">{count}</button>
<button onclickcapture={handler} onclick={handler}>b</button>
<svelte:element this="div" ongotpointercapture={handler} />
