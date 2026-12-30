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
	let list = $state(data.list);
	$effect(() => {
		list = data.list;
	});
	const STATUSES = ['new', 'open'];
	const visible = $derived(items.filter((item) => ['new', 'open'].includes(item.status)));
	const open = $derived(rows.filter((row) => STATUSES.indexOf(row.status) >= 0));
</script>

<p>{visible.length} {open.length}</p>
{#each list as item}
	<p>{list.indexOf(item)}</p>
{/each}
