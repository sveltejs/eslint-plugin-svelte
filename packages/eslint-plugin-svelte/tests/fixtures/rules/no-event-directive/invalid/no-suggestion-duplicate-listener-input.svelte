<script>
	const a = () => {};
	const b = () => {};
</script>

<button on:click={a} on:click|passive={b}>Test</button>
