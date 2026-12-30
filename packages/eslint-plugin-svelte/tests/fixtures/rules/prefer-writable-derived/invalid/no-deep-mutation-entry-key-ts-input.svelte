<script lang="ts">
	import Child from './Child.svelte';

	const { data }: { data: { rows: Record<string, { name: string }>; use: (id: string) => void } } = $props();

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
	const ids = $derived(Object.keys(b).length === 0 ? [] : Object.entries(b).map((entry) => entry[0]));
	for (const entry of Object.entries(c)) {
		data.use(entry[0]);
	}
	const first = Object.entries(d)[0];
	const [id, row] = first;
	data.use(id);
	data.use(first[0]);
</script>

{#each Object.entries(a) as entry}
	<Child id={entry[0]} />
	<p>{entry[1].name}</p>
{/each}
<Child {ids} />
<p>{row.name}</p>
