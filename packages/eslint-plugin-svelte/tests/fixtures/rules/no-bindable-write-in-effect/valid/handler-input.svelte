<script>
	let { id, value = $bindable() } = $props();

	function reset() {
		value = id;
	}
</script>

<button onclick={reset}>{value}</button>
<input bind:value={() => value, (v) => (value = v)} />
