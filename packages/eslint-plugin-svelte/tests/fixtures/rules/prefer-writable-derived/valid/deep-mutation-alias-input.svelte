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

	let j = $state(data.j);
	$effect(() => {
		j = data.j;
	});

	const item = a.items[0];
	item.name = 'foo';
	const {
		list: [first]
	} = b;
	first.name = 'foo';
	let last;
	last = c;
	last.name = 'foo';
	for (const row of d) row.name = 'foo';
	const derived = $derived(e.items);
	derived.push(1);
	const chosen = $derived.by(() => {
		return f.items;
	});
	chosen.push(1);
	(g ?? {}).name = 'foo';
	const box = { h };
	box.h.name = 'foo';
	const { owner = i } = data;
	owner.name = 'foo';
	const copy = [...j];
	copy.sort();
	copy[0].name = 'foo';
</script>
