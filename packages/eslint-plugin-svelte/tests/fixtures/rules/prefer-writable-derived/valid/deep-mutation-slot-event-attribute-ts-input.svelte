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
	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const onselect = (index: number) => b[index];
</script>

<slot onselect={(index) => a[index]} />
<slot {onselect} />
