<script lang="ts">
	const { data }: { data: any } = $props();
	let model = $state(data.model);
	$effect(() => {
		model = data.model;
	});
	let list = $state(data.list);
	$effect(() => {
		list = data.list;
	});
	let rows = $state(data.rows);
	$effect(() => {
		rows = data.rows;
	});
	const selected = $derived(model.selected);
	const visible = $derived(model.items.filter((item) => selected.includes(item.id)));
	const open = $derived(list.items.filter((item) => later.includes(item.id)));
	const { selected: later } = list;
	const KEYS = Object.keys(data);
</script>

<p>{visible.length} {open.length}</p>
{#each rows as row}
	<p>{row.tags.includes(row.main)} {KEYS.includes(row.key)}</p>
{/each}
