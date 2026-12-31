<script lang="ts">
	import Child from './Child.svelte';

	const { data } = $props();

	let mode = $state('idle');
	$effect(() => {
		mode = data.loading ? ('busy' as const) : ('idle' as const);
	});

	let rows = $state(data.rows);
	$effect(() => {
		rows = data.rows;
	});
	const labels = $derived(rows.map((row) => row.name));
	const total = $derived(rows.filter((row) => row.active).length);
	const sorted = $derived.by(() => {
		const [, ...rest] = rows;
		return rest.sort((x, y) => x.rank - y.rank);
	});
	function remove(i) {
		rows = rows.slice(0, i).concat(rows.slice(i + 1));
	}
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (rows = data.rows)} />
<input bind:value={() => rows, (value) => (rows = value.trim())} />
{#each rows as row}{row.name}{/each}
<Child {mode} {total} keys={Object.keys(rows)} name={rows[0]?.name ?? ''} {remove} />
{labels.join()}{sorted.length}
