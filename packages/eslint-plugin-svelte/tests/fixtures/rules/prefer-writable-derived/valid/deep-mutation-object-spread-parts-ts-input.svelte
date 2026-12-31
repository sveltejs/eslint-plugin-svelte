<script lang="ts">
	import Child from './Child.svelte';

	interface Row {
		id: number;
		name: string;
		active: boolean;
	}

	const { data }: { data: any } = $props();

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	const mixed = $derived(a.map((row: Row) => ({ ...data.helper, label: row.name })));

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const copies = b.map((row: any) => ({ ...row, owner: row.owner }));
	copies[0].owner.name = '';

	let c = $state(data.rows);
	$effect(() => {
		c = data.rows;
	});
</script>

{mixed.length}
<Child rows={c.map((row) => ({ ...row, label: row.name }))} />
