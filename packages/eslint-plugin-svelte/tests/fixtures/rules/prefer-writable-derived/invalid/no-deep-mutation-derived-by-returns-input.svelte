<script>
	import Child from './Child.svelte';

	const { data } = $props();

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	const active = $derived.by(() => {
		if (!data.enabled) return [];
		const rows = a.filter((row) => row.active);
		return rows;
	});
</script>

<Child count={active.length} />
