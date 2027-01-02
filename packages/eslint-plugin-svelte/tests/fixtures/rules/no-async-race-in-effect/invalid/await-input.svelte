<script>
	let { id } = $props();
	let data = $state();

	$effect(() => {
		(async () => {
			const response = await fetch(id);
			if (!response.ok) return;
			data = await response.json();
		})();
	});

	$effect(async () => {
		data = await load(id);
	});

	$effect(() => {
		(async () => {
			for await (const chunk of stream(id)) {
				data = chunk;
			}
		})();
	});
</script>

{data}
