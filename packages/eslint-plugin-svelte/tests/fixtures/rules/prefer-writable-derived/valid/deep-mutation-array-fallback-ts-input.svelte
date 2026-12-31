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
	const active = $derived(a?.filter((row: Row) => row.active) ?? data.rows);

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const list = $derived(b ?? []);
	const sorted = $derived(list.sort());

	let c = $state(data.rows);
	$effect(() => {
		c = data.rows;
	});
	const names = c.map((row: Row) => row.name);
	const alias = names;
	alias.includes = data.includes;
</script>

<Child count={active.length} />
{sorted.length}
{names.includes(c)}
