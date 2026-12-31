<script>
	const { data } = $props();

	let a = $state(data.a);
	$effect(() => {
		a = data.a;
	});

	let b = $state(data.b);
	$effect(() => {
		b = data.b;
	});

	let c = $state(data.c);
	$effect(() => {
		c = data.c;
	});

	let d = $state(data.d);
	$effect(() => {
		d = data.d;
	});

	let e = $state(data.e);
	$effect(() => {
		e = data.e;
	});

	let f = $state(data.f);
	$effect(() => {
		f = data.f;
	});

	let g = $state(data.g);
	$effect(() => {
		g = data.g;
	});

	let h = $state(data.h);
	$effect(() => {
		h = data.h;
	});

	let i = $state(data.i);
	$effect(() => {
		i = data.i;
	});

	a.forEach((row) => {
		row.name = 'foo';
	});
	b.filter((row) => row.done)[0].name = 'foo';
	c.map((row) => row.owner)[0].name = 'foo';
	d.toSorted((x, y) => {
		x.done = true;
		return 0;
	});
	e.reduce((all, row) => [...all, row], [])[0].name = 'foo';
	f.forEach(data.callback);
	data.cache.map(() => g);
	const weights = $derived(new Map(h.map((row) => [row, row.weight])));
	new Set(i).forEach((value, key) => {
		key.name = 'foo';
	});
</script>

{#each weights.keys() as row}<input bind:value={row.name} />{/each}
