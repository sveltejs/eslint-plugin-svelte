<script lang="ts">
	interface Row {
		id: number;
		name: string;
		active: boolean;
	}

	const { data }: { data: { rows: Row[]; query: string; title: string } } = $props();

	let a = $state(data.query);
	$effect(() => {
		a = data.query;
	});
	const byId = $derived(data.rows.filter((row) => String(row.id).includes(a)));

	let b = $state(data.query);
	$effect(() => {
		b = data.query;
	});
	const byLowerId = $derived(
		data.rows.filter((row) => String(row.id).toLowerCase().includes(b))
	);

	let c = $state(data.query);
	$effect(() => {
		c = data.query;
	});
	const title = String(data.title);
	const marked = $derived(title.replace(c, '*'));
</script>

{byId.length}
{byLowerId.length}
{marked}
