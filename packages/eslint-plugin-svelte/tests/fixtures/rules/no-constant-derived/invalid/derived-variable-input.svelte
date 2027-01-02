<script>
	const derived = $derived(0);

	function create(derived) {
		let count = $derived(1);
		return () => count + derived;
	}
</script>

{derived}{create(1)()}
