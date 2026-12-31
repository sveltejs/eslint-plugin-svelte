<script>
	const { data } = $props();

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	const names = a.map((row) => row.name).filter((name, index, all) => {
		all.indexOf = data.indexOf;
		return all.indexOf(name) === index;
	});

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const rows = b.filter((row, index, all) => {
		all[0].name = '';
		return index > 0;
	});
</script>

{names.length}
{rows.length}
