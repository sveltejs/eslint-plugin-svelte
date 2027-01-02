<script>
	let { stream } = $props();
	let data = $state();

	$effect(() => {
		(async () => {
			for await (const chunk of stream) {
				data = chunk;
			}
		})();
	});
</script>

{data}
