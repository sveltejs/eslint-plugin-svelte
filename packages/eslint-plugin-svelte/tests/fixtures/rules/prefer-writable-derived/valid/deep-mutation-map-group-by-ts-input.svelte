<script lang="ts">
	const { data }: { data: any } = $props();
	let rows = $state(data.rows);
	$effect(() => {
		rows = data.rows;
	});
	let items = $state(data.items);
	$effect(() => {
		items = data.items;
	});
	const groups = $derived(Map.groupBy(rows, (row) => row.category));
	Map.groupBy(items, (item) => item.category).forEach((group, category) => {
		category.name = 'a';
	});
</script>

{#each groups.keys() as category}
	<input bind:value={category.name} />
{/each}
<p>{rows[0].category.name} {items.length}</p>
