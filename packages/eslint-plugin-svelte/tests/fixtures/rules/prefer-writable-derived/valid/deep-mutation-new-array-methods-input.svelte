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
</script>

<Child rows={a.toReversed()} />
<Child rows={b.toSpliced(0, 1)} />
<Child rows={c.with(0, c[1])} />
