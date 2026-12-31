<script>
	const { data } = $props();

	let model = $state(data.model);
	$effect(() => {
		model = data.model;
	});
	const { user, rows } = $derived(model);
	const done = $derived(rows.filter((row) => row.done).map((row) => ({ ...row, label: row.name })));
	const sorted = $derived([...rows].sort((x, y) => x.count - y.count));
	const names = $derived(
		Object.values(rows)
			.sort((x, y) => x.name.localeCompare(y.name))
			.reverse()
	);
	const ids = $derived(new Set(rows.map((row) => row.id)));
	const max = $derived(Math.max(...rows.map((row) => row.count)));
	const profiles = $derived(rows.map(({ id, profile }) => ({ ...profile, value: id })));
	const labels = $derived(rows.map((row) => row.name));
	const text = $derived(labels.sort().join(', '));
	const reversed = $derived.by(() => {
		const copy = [...rows];
		copy.reverse();
		return copy;
	});
	const { title = user.name, [user.id]: role } = $derived(data.overrides);
	const total = $derived(rows.reduce((sum, row) => sum + row.count, 0));
	const found = $derived.by(() => {
		const { id } = user;
		return rows.find((row) => row.id === id);
	});
	let last;
	last = model = data.next;
	console.log(JSON.stringify(last, undefined, data.indent), new Date(user.date).getTime());
	for (const row of rows) console.log(row.name.trim());
</script>

{#each done as { label }}{label}{/each}{sorted[0].name}{names[0].name}{ids.has(1)}{max}{profiles[0]
	.value}{text}{reversed[0].name}{title}{role}{total}{found?.name}
