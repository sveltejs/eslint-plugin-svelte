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

	const done = $derived(a.filter((row) => row.done).map((row) => row.name));
	const sorted = $derived([...b].sort((x, y) => x.count - y.count));
	const total = $derived(c.reduce((sum, row) => sum + row.count, 0));
	const found = $derived(d.find((row) => row.id === data.id));
	const { owner } = e;
	const year = $derived(new Date(f.date).getTime());
	console.log(JSON.stringify(g, null, 2), owner.name);
	for (const row of h) console.log(row.name.trim());
	const labels = $derived.by(() => {
		const active = i.filter(Boolean);
		return active.map((row) => ({ label: row.name }));
	});
</script>

{done.join(', ')}{sorted[0].name}{total}{found?.name}{year}
{#each labels as { label }}{label}{/each}
