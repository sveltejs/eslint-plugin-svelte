<script>
	import Child from './Child.svelte';
	const { data } = $props();
	let rows = $state(data.rows);
	$effect(() => {
		rows = data.rows;
	});
	let items = $state(data.items);
	$effect(() => {
		items = data.items;
	});
	let names = $state(data.names);
	$effect(() => {
		names = data.names;
	});
	const active = $derived(rows.filter((row) => row.active));
	const { length } = names;
</script>

<Child total={active.length} many={items.length > 1} />
<p>{items.length} {length}</p>
