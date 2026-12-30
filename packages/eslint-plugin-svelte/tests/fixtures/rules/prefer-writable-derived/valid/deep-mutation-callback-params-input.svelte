<script>
	const { data } = $props();
	let items = $state(data.items);
	$effect(() => {
		items = data.items;
	});
	let rows = $state(data.rows);
	$effect(() => {
		rows = data.rows;
	});
	let posts = $state(data.posts);
	$effect(() => {
		posts = data.posts;
	});
	let names = $state(data.names);
	$effect(() => {
		names = data.names;
	});
	let sums = $state(data.sums);
	$effect(() => {
		sums = data.sums;
	});
	let groups = $state(data.groups);
	$effect(() => {
		groups = data.groups;
	});
	let counts = $state(data.counts);
	$effect(() => {
		counts = data.counts;
	});
	items.forEach((item, ...rest) => {
		rest[1][0].done = true;
	});
	rows.forEach((row, index, all) => {
		all[index].done = true;
	});
	posts.toSorted((a, b) => {
		b.done = true;
		return 0;
	});
	names.reduce((a, b) => {
		a.done = true;
		return b;
	});
	sums.reduce((last, item) => {
		if (last) last.done = true;
		return item;
	}, null);
	Array.from(groups, (group) => group)[0].done = true;
	Object.groupBy(counts, (count) => count.type).a[0].done = true;
</script>

<p>{items.length}</p>
