<script lang="ts">
	import Child from './Child.svelte';

	interface Row {
		id: number;
		name: string;
		active: boolean;
	}

	const { data }: { data: { rows: Row[]; query: string; title: string } } = $props();

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	const [first, ...others] = $derived(a);

	let query = $state(data.query);
	$effect(() => {
		query = data.query;
	});
	const title = $derived(String(data.title).concat(query));

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const getNames = () => b.map((row) => row.name);
</script>

{first.name}
<Child count={others.length} />
<Child {title} />
{getNames()}
