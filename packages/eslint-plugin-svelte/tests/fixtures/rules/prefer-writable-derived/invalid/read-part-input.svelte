<script>
	import Child from './Child.svelte';

	const { data } = $props();

	let model = $state(data.model);
	$effect(() => {
		model = data.model;
	});
	const { a, b, d, e, f, g } = $derived(model);

	// Other code gets only a part of the object.
	data.save(a.id);
	const getName = () => a.name;
	const name = $derived.by(getName);
	const nested = $derived(b.map((row) => row.tags.map(() => row)));
	const names = $derived(Array.from(d, (row) => row.name));
	const keys = ['id'];
	const json = $derived(JSON.stringify(e, keys, 2));
	const matched = $derived(data.rows.filter((row) => row.name.includes(f)));
</script>

{name}{nested.length}{names.length}{json}{matched.length}
<Child count={g.length} />
