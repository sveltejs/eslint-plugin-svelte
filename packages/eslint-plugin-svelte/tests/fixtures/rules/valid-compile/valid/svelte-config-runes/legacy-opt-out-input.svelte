<svelte:options runes={false} />

<script>
	let count = 0;
	function increment() {
		count += 1;
	}
</script>

<button onclick={increment}>{count}</button>
