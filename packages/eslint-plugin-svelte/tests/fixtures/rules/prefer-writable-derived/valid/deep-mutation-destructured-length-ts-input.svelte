<script lang="ts">
	import Child from './Child.svelte';

	interface Row {
		id: number;
		name: string;
		active: boolean;
	}

	const { data }: { data: { rows: Row[]; box: any } } = $props();

	let a = $state(data.box);
	$effect(() => {
		a = data.box;
	});
	const { length: size } = a;

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const { length: total, 0: first } = $derived(b.filter((row) => row.active));

	let c = $state(data.rows);
	$effect(() => {
		c = data.rows;
	});
	const { length, ...rest } = c.slice();
</script>

<Child {size} />
<Child {total} {first} />
<Child {length} {rest} />
