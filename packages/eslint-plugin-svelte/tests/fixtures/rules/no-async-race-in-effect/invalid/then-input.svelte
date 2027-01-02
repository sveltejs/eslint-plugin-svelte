<script>
	let { id } = $props();
	let data = $state();

	$effect(() => {
		load(id).then((result) => {
			data = result;
		});
	});

	$effect.pre(() => {
		if (!id) return;
		load(id)
			.then((response) => response.json())
			.then(({ items }) => {
				items.forEach((item) => {
					data = item;
				});
			});
	});
</script>

{data}
