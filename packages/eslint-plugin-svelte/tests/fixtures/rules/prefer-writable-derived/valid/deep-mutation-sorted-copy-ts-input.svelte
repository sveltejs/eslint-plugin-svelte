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
	a.sort();
	const sorted = [...b].sort((x, y) => {
		x.done = true;
		return 0;
	});
	[...c].reverse()[0].done = true;
</script>

{sorted.length}
<Child rows={[...d].sort()} />
