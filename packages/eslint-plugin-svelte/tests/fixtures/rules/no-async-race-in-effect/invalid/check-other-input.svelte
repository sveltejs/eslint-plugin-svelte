<script>
	let { id, filter } = $props();
	let data = $state();
	let error = $state();

	$effect(() => {
		const previous = data ?? 'none';
		load(id, previous).then((result) => {
			data = result;
		});
	});

	$effect(() => {
		let query = id;
		if (!query) return;
		if (filter) query = filter;
		load(query).then((result) => {
			data = result;
		});
	});

	$effect(() => {
		if (error) error = null;
		load(id).then((result) => {
			data = result;
		});
	});
</script>

{data}{error}
