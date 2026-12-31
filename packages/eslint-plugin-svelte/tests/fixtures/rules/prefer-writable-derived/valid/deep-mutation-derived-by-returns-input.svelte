<script>
	import Child from './Child.svelte';

	const { data } = $props();

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	const active = $derived.by(() => {
		if (!data.enabled) return data.fallback;
		return a.filter((row) => row.active);
	});

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const all = $derived.by(() => {
		if (data.enabled) return b;
		return [...b];
	});
	const sorted = $derived(all.sort());
</script>

<Child count={active.length} />
{sorted.length}
