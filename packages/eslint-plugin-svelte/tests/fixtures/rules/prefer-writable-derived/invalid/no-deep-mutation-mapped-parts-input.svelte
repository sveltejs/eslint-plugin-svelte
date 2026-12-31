<script>
	import Child from './Child.svelte';

	const { data } = $props();

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	const names = $derived(
		a.map((row) => row.name ?? '').sort((x, y) => x.localeCompare(y))
	);

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const pairs = $derived(Array.from(b.entries()));
</script>

{names.length}
{#each pairs as [index, row]}<Child {index} />{row.name}{/each}
