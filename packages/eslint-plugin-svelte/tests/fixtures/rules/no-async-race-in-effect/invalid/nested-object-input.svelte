<script>
	const state = $state({ search: { query: '', items: [] } });
	let data = $state();

	$effect(() => {
		load(state.search.query).then((items) => {
			state.search.items = items;
		});
	});

	$effect(() => {
		const {
			search: { query }
		} = state;
		load(query).then((items) => {
			data = items;
		});
	});
</script>

<input bind:value={state.search.query} />
{data}{state.search.items.length}
