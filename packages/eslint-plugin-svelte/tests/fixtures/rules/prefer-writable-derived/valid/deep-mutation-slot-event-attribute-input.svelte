<script>
	const { data } = $props();

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const onselect = (index) => b[index];
</script>

<slot onselect={(index) => a[index]} />
<slot {onselect} />
