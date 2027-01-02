<script>
	const search = $state({ id: 1, request: { loading: false }, items: [] });

	$effect(() => {
		if (search.request.loading) return;
		search.request.loading = true;
		load(search.id).then((items) => {
			search.items = items;
			search.request.loading = false;
		});
	});
</script>

<input bind:value={search.id} />
{search.items.length}
