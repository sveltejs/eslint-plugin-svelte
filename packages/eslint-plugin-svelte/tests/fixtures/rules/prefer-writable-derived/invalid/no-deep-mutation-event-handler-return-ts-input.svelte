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
	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	let c = $state(data.rows);
	$effect(() => {
		c = data.rows;
	});
	const dismiss = () => (c = c.slice(1));

	let d = $state(data.rows);
	$effect(() => {
		d = data.rows;
	});
	function next() {
		return (d = d.slice(1));
	}
	next();
</script>

<button onclick={() => (a = a.slice(1))}>Dismiss ({a.length})</button>
<svelte:window onkeydown={() => (b = b.slice(1))} />
<button onclick={dismiss}>{c.length}</button>
<button onclick={() => next()}>{d.length}</button>
