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

	let e = $state(data.e);
	$effect(() => {
		e = data.e;
	});

	let f = $state(data.f);
	$effect(() => {
		f = data.f;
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

	let k = $state(data.k);
	$effect(() => {
		k = data.k;
	});

	let l = $state(data.l);
	$effect(() => {
		l = data.l;
	});

	let m = $state(data.m);
	$effect(() => {
		m = data.m;
	});

	let n = $state(data.n);
	$effect(() => {
		n = data.n;
	});

	let picked = $state([]);
	a.reduce((x, y) => (x.score > y.score ? x : y)).name = 'foo';
	data.edit(() => b);
	Reflect.set(e, 0, null);
	window.save(f);
	class Editor {
		rows = h;
	}
	new Editor().rows[0].name = 'foo';
	const [removed] = [...i].splice(0, 1);
	removed.name = 'foo';
	j.values().next().value.name = 'foo';
	export { k };
</script>

{#each l as row}<input type="checkbox" bind:group={picked} value={row} />{/each}
<select bind:value={picked[0]}>
	{#each m as value}<option {value}>{value.name}</option>{/each}
	{#each n as row}<option>{row}</option>{/each}
</select>
<input bind:value={picked[0].name} />
