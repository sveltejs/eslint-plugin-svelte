<script lang="ts">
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
	const names = a.map((row: Row) => row.name).filter((name: string, index: number, all: string[]) => {
		all.indexOf = data.indexOf;
		return all.indexOf(name) === index;
	});

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const rows = b.filter((row: Row, index: number, all: Row[]) => {
		all[0].name = '';
		return index > 0;
	});
</script>

{names.length}
{rows.length}
