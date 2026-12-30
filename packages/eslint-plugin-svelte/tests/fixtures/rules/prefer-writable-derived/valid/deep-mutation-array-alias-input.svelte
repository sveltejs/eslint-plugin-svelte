<script>
	import Child from './Child.svelte';

	const { data } = $props();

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
