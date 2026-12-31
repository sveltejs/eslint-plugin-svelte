<script>
	const { data } = $props();

	let model = $state(data.model);
	$effect(() => {
		model = data.model;
	});
	const { user, rows } = $derived(model);
	const done = $derived(rows.filter((row) => row.done).map((row) => ({ label: row.name })));
	const sorted = $derived([...rows].sort((x, y) => x.count - y.count));
	const total = $derived(rows.reduce((sum, row) => sum + row.count, 0));
	const found = $derived.by(() => {
		const { id } = user;
		return rows.find((row) => row.id === id);
	});
	let last;
	last = model = data.next;
	console.log(JSON.stringify(last, undefined, 2), new Date(user.date).getTime());
	for (const row of rows) console.log(row.name.trim());
</script>

{#each done as { label }}{label}{/each}{sorted[0].name}{total}{found?.name}
