<script lang="ts">
	import Child from './Child.svelte';

	interface Row {
		id: string;
		name: string;
		done: boolean;
	}

	const { data }: { data: { rows: Row[] & { stop: () => void }; action: any } } = $props();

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
	const get = () => c;
	get()[0].name = '';

	let d = $state(data.rows);
	$effect(() => {
		d = data.rows;
	});
	$effect(() => d.stop);

	let e = $state(data.rows);
	$effect(() => {
		e = data.rows;
	});
</script>

<Child onclick={() => a} />
<div {@attach () => b}></div>
<button onclick={get}>{c.length}</button>
<div use:data.action={() => e}></div>
