<script>
	import Child from './Child.svelte';
	const { data } = $props();
	let items = $state(data.items);
	$effect(() => {
		items = data.items;
	});
	let rows = $state(data.rows);
	$effect(() => {
		rows = data.rows;
	});
	let names = $state(data.names);
	$effect(() => {
		names = data.names;
	});
	let posts = $state(data.posts);
	$effect(() => {
		posts = data.posts;
	});
	let sums = $state(data.sums);
	$effect(() => {
		sums = data.sums;
	});
	let counts = $state(data.counts);
	$effect(() => {
		counts = data.counts;
	});
	let teams = $state(data.teams);
	$effect(() => {
		teams = data.teams;
	});
	const labels = $derived(items.map((item, index) => ({ index, label: item.name.trim() })));
	rows.forEach((row, index) => data.log(index));
	const strings = $derived(names.map(String));
	const lengths = $derived(Array.from(posts, (post, i) => post.text.length + i));
	const total = $derived(sums.reduce((sum, item) => sum + item.price, 0));
	const byType = $derived(
		counts.reduce((acc, item) => {
			acc[item.type] = (acc[item.type] ?? 0) + 1;
			return acc;
		}, {})
	);
	const groups = $derived(Object.groupBy(teams, (team) => team.type));
</script>

<Child {labels} {strings} {lengths} {total} {byType} />
<p>{groups.a.length}</p>
