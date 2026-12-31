<script>
	import Child from './Child.svelte';

	const { data } = $props();

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	const mixed = $derived(a.map((row) => ({ ...data.helper, label: row.name })));

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const copies = b.map((row) => ({ ...row, owner: row.owner }));
	copies[0].owner.name = '';

	let c = $state(data.rows);
	$effect(() => {
		c = data.rows;
	});
</script>

{mixed.length}
<Child rows={c.map((row) => ({ ...row, label: row.name }))} />
