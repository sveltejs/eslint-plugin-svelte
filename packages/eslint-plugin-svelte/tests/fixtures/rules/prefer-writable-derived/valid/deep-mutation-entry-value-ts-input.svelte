<script lang="ts">
	import Child from './Child.svelte';

	const { data }: { data: { rows: any; pairs?: any; use: (value: unknown) => void } } = $props();

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	let c = $state(data.rows);
	$effect(() => {
		c = data.rows;
	});
	let d = $state(data.rows);
	$effect(() => {
		d = data.rows;
	});
	for (const entry of Object.entries(b)) {
		entry[1].name = '';
	}
	for (const entry of data.pairs ?? c) {
		data.use(entry[0]);
	}
	let index = $state(0);
</script>

{#each Object.entries(a) as entry}
	<Child row={entry[1]} />
{/each}
{#each Object.entries(d) as entry}
	<Child value={entry[index]} />
{/each}
