<script>
	let { load } = $props();
	const search = $state({ query: '', loading: false, items: [] });

	$effect(() => {
		if (!search.query) return;
		search.loading = true;
		load(search.query).then((items) => {
			search.items = items;
			search.loading = false;
		});
	});
</script>

<input bind:value={search.query} />
{search.items.length}
