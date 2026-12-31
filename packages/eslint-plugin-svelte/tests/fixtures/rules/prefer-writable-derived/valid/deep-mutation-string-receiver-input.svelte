<script>
	const { data } = $props();

	const String = data.convert;

	let a = $state(data.query);
	$effect(() => {
		a = data.query;
	});
	const byId = $derived(data.rows.filter((row) => String(row.id).includes(a)));

	let b = $state(data.query);
	$effect(() => {
		b = data.query;
	});
	const byName = $derived(data.rows.filter((row) => row.name.toLowerCase().includes(b)));
</script>

{byId.length}
{byName.length}
