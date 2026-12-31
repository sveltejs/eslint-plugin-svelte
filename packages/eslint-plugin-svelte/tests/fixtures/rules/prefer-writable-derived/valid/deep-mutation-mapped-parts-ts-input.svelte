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
	const owners = $derived(
		a.map((row: any) => row.owner).sort((x: any, y: any) => {
			x.done = true;
			return 0;
		})
	);

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const pairs = $derived(Array.from(b.entries(), (entry) => [entry[1]]));
</script>

{owners.length}
{#each pairs as [row]}<Child {row} />{/each}
