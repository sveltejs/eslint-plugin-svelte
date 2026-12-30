<script>
	import Child from './Child.svelte';
	const { data } = $props();
	let dict = $state(data.dict);
	$effect(() => {
		dict = data.dict;
	});
	let pairs = $state(data.pairs);
	$effect(() => {
		pairs = data.pairs;
	});
	let list = $state(data.list);
	$effect(() => {
		list = data.list;
	});
	let moved = $state(data.moved);
	$effect(() => {
		moved = data.moved;
	});
	let entries = Object.entries(list);
	entries = [[list.first, 1]];
	Object.entries(moved)
		.map(([key, value]) => [value, key])
		.forEach(([value]) => {
			value.done = true;
		});
</script>

{#each Object.entries(dict) as [id, row]}
	<input {id} bind:value={row.name} />
{/each}
{#each Object.entries(pairs) as pair}
	<Child {pair} />
{/each}
{#each entries as [item]}
	<Child {item} />
{/each}
