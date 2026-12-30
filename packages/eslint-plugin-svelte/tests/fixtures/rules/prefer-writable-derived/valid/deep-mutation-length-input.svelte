<script>
	const { data } = $props();
	let items = $state(data.items);
	$effect(() => {
		items = data.items;
	});
	let rows = $state(data.rows);
	$effect(() => {
		rows = data.rows;
	});
	let box = $state(data.box);
	$effect(() => {
		box = data.box;
	});
	const clear = () => (items.length = 0);
	const grow = () => rows.length++;
	const resize = () => (box.length.value = 1);
</script>

<button onclick={() => (clear(), grow(), resize())}>{items.length}{rows.length}</button>
