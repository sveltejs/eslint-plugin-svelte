<script lang="ts">
	import Child from './Child.svelte';

	interface Row {
		id: number;
		name: string;
		active: boolean;
	}

	const { data }: { data: { rows: Row[]; all: boolean } } = $props();

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	const active = $derived(a?.filter((row) => row.active) ?? []);

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const shown = $derived(data.all ? [...b] : b.filter((row) => row.active));

	let c = $state(data.rows);
	$effect(() => {
		c = data.rows;
	});
	const filtered = $derived(c.filter((row) => row.active));
	const sorted = $derived(filtered.sort((x, y) => x.id - y.id));

	let d = $state(data.rows);
	$effect(() => {
		d = data.rows;
	});
	const names = $derived(d.map((row) => row.name));
	const json = $derived(JSON.stringify(names));
</script>

<Child count={active.length} />
<Child count={shown.length} />
<Child count={sorted.length} />
<Child {json} count={names.filter(Boolean).length} />
