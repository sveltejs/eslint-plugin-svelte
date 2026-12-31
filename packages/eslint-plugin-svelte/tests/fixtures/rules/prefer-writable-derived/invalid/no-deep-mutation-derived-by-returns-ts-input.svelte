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
		if (!data.enabled) return [];
		const rows = a.filter((row: Row) => row.active);
		return rows;
	});
</script>

<Child count={active.length} />
