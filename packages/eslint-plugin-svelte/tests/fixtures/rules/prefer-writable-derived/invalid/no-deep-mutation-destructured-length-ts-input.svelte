<script lang="ts">
	import Child from './Child.svelte';

	interface Row {
		id: number;
		name: string;
		active: boolean;
	}

	const { data }: { data: { rows: Row[] } } = $props();

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	const { length: total } = $derived(a.filter((row) => row.active));

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const { length } = b.map((row) => row.name);

	let c = $state(data.rows);
	$effect(() => {
		c = data.rows;
	});
	let count = $state(0);
	function update() {
		({ length: count } = c.filter((row) => row.active));
	}

	let d = $state(data.rows);
	$effect(() => {
		d = data.rows;
	});
	const { 0: id, 1: row } = Object.entries(d)[0];
</script>

<Child {total} />
<Child {length} />
<button onclick={update}>Update</button>
<Child {count} />
<Child {id} />
<p>{row.name}</p>
