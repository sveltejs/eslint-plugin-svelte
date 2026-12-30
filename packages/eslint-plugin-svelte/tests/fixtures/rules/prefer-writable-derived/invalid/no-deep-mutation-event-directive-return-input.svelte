<script>
	const { data } = $props();

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
</script>

<button on:click={() => (a = a.slice(1))}>Dismiss ({a.length})</button>
