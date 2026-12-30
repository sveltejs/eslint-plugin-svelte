<script>
	const { data } = $props();
	let rows = $state(data.rows);
	$effect(() => {
		rows = data.rows;
	});
	rows.reduce(
		(first, row) => {
			first.done = true;
			return row.count > 1;
		},
		...data.initial
	);
</script>

<p>{rows[0].done}</p>
