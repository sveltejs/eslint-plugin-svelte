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
	const names = $derived(
		a.map((row: Row) => row.name ?? '').sort((x: string, y: string) => x.localeCompare(y))
	);

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const pairs = $derived(Array.from(b.entries()));
</script>

{names.length}
{#each pairs as [index, row]}<Child {index} />{row.name}{/each}
