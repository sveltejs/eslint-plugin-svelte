<script lang="ts">
	import Child from './Child.svelte';

	interface Row {
		id: string;
		name: string;
		done: boolean;
	}

	const { data }: { data: { rows: Row[]; filter: any; use: (value: unknown) => void } } = $props();

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	const names = a.map((row) => row.name);
	names.filter = data.filter;

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const list = b.map((row) => row.name);
	data.use(list);
</script>

<Child total={names.filter(Boolean)} />
<Child total={list.includes(b)} />
