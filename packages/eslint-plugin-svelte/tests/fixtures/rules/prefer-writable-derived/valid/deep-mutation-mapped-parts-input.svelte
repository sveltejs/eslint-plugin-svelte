<script>
	import Child from './Child.svelte';

	const { data } = $props();

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	const owners = $derived(
		a.map((row) => row.owner).sort((x, y) => {
			x.done = true;
			return 0;
		})
	);

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const pairs = $derived(Array.from(b.entries(), (entry) => [entry[1]]));
</script>

{owners.length}
{#each pairs as [row]}<Child {row} />{/each}
