<script lang="ts">
	interface Row {
		id: number;
		name: string;
		active: boolean;
	}

	const { data }: { data: { rows: Row[] } } = $props();

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	const unique = $derived(
		a.map((row) => row.name).filter((name, index, all) => all.indexOf(name) === index)
	);

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const names = $derived(b.map((row) => row.name));
	const uniqueNames = $derived(names.filter((name, index, all) => all.indexOf(name) === index));
</script>

{unique.length}
{uniqueNames.length}
