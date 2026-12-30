<script lang="ts">
	import Child from './Child.svelte';
	const { data }: { data: any } = $props();
	let rows = $state(data.rows);
	$effect(() => {
		rows = data.rows;
	});
	let items = $state(data.items);
	$effect(() => {
		items = data.items;
	});
	rows.forEach(function (this: void, row, index) {
		data.log(index, row.name === 'a');
	});
	const total = $derived(
		items.reduce(function (this: void, sum, item) {
			return sum + item.price;
		}, 0)
	);
</script>

<Child {total} />
