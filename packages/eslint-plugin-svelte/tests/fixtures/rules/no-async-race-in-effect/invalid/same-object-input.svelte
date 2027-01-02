<script>
	const search = $state({ query: '', items: [] });
	let data = $state();

	$effect(() => {
		load(search.query).then((items) => {
			search.items = items;
		});
	});

	$effect(() => {
		const { query } = search;
		load(query).then((items) => {
			data = items;
		});
	});
</script>

<input bind:value={search.query} />
{data}{search.items.length}
