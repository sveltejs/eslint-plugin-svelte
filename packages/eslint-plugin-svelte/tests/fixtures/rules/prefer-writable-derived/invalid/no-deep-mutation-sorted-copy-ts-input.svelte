<script lang="ts">
	interface Row {
		id: string;
		name: string;
		done: boolean;
	}

	const { data }: { data: { rows: Row[] } } = $props();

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
	const byName = $derived([...a].sort((x, y) => x.name.localeCompare(y.name)));
	const reversed = $derived(b.slice().reverse());
	const done = $derived(c.filter((row) => row.done).sort((x, y) => Number(x.id) - Number(y.id)));
</script>

{#each byName as row}{row.name}{/each}
{#each reversed as row}{row.name}{/each}
{done.length}
