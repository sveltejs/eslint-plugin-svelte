<script>
	let { updates, status = $bindable() } = $props();

	$effect(() => {
		(async () => {
			for await (status of updates) {
				if (status === 'done') break;
			}
		})();
	});
</script>

{status}
