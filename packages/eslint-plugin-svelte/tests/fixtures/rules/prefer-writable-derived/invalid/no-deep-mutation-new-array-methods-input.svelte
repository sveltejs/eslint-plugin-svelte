<script>
	import Child from './Child.svelte';

	const { data } = $props();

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
	const ordered = $derived(a.toReversed());
</script>

<Child total={ordered.length} />
<Child total={b.toSpliced(0, 1).length} />
<Child total={c.with(0, data.rows[1]).length} />
