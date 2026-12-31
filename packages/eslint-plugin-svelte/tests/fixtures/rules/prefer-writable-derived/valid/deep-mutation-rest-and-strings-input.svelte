<script>
	import Child from './Child.svelte';

	const { data } = $props();

	let a = $state(data.rows);
	$effect(() => {
		a = data.rows;
	});
	const [first, ...others] = $derived(a);

	let b = $state(data.rows);
	$effect(() => {
		b = data.rows;
	});
	const getRows = () => b;
	getRows()[0].name = '';

	let query = $state(data.query);
	$effect(() => {
		query = data.query;
	});
	const title = $derived(data.title.concat(query));
</script>

{first.name}
<Child {others} />
{getRows()}
{title}
