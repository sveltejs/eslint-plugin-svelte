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
	let items = $state(data.items);
	$effect(() => {
		items = data.items;
	});
	let selected = model.selected;
	selected = data.matcher;
	selected.includes(model.id);
	const { matcher = data.matcher } = list;
	matcher.includes(list.id);
	rows.map(() => data.matcher)[0].includes(rows[0]);
	const either = data.matcher || items;
	either.includes(items[0]);
</script>

<p>{model.id.name} {list.id.name} {rows[0].name} {items[0].name}</p>
