<script lang="ts">
	interface Row {
		id: string;
		name: string;
		done: boolean;
	}

	const { data }: { data: { rows: Row[] } } = $props();

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
</script>

<button on:click={() => (a = a.slice(1))}>Dismiss ({a.length})</button>
