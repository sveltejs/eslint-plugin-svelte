<script>
	import Child from './Child.svelte';

	const { data } = $props();

	let rows = $state(data.rows);
	$effect(() => {
		rows = data.rows;
	});
	function update(id) {
		rows = rows.filter((row) => row.id !== id);
		rows = [...rows, { id, filter: 'all', values: [] }];
		rows = rows.map((row) => (row.id === id ? { ...row, done: !row.done } : row));
	}
</script>

<button onclick={() => update(1)}>{rows.length}</button>
<Child onclear={() => (rows = null)} />
