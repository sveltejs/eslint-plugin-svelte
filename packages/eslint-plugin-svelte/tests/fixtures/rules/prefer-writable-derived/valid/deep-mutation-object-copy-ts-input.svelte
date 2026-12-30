<script lang="ts">
	import Child from './Child.svelte';

	interface Row {
		id: string;
		name: string;
		done: boolean;
	}

	const { data }: { data: { rows: Row[]; use: (value: unknown) => void } } = $props();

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
	const box = { rows: a };
	box.rows[0].done = true;

	const copies = $derived(b.map((row) => ({ ...row })));
	data.use(copies);

	const tools = { rows: c, map: data.use };
	tools.map(1);
</script>

<Child options={d.map((row) => ({ row }))} />
