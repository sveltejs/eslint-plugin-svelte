<script lang="ts">
	import Child from './Child.svelte';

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
	const names = $derived(a.map((row) => row.name));

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const done = $derived.by(() => b.filter((row) => row.done));
	const doneCount = $derived(done.filter(Boolean).length);
</script>

<Child total={names.filter(Boolean).length} />
{#each names as name}{name}{/each}
<Child total={doneCount} />
