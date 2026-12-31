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
	const active = $derived.by(() => {
		if (!data.enabled) return data.fallback;
		return a.filter((row: Row) => row.active);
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
