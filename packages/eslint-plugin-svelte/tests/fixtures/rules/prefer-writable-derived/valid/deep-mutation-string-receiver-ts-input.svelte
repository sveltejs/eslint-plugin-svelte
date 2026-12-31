<script lang="ts">
	interface Row {
		id: number;
		name: string;
		active: boolean;
	}

	const { data }: { data: any } = $props();

	const String = data.convert;

	let a = $state(data.query);
	$effect(() => {
		a = data.query;
	});
	const byId = $derived(data.rows.filter((row: Row) => String(row.id).includes(a)));

	let b = $state(data.query);
	$effect(() => {
		b = data.query;
	});
	const byName = $derived(data.rows.filter((row: Row) => row.name.toLowerCase().includes(b)));
</script>

{byId.length}
{byName.length}
