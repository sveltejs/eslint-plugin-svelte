<script>
	let { id } = $props();
	let data = $state();

	$effect(() => {
		const current = id;
		(async () => {
			const response = await fetch(current);
			if (current !== id) return;
			data = await response.json();
		})();
	});
</script>

{data}
