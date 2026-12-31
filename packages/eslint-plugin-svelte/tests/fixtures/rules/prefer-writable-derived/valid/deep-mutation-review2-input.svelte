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

	let picked = $state();
	let group = $state();
	let draft = $state({});
	const getDraft = () => (d ??= { name: 'foo' });
	getDraft().name = 'foo';
	Object.assign(draft, e);
	f.reduce((previous, current) => {
		if (previous) previous.end = current.start - 1;
		return current;
	}, null);
	edit(g);
</script>

<select bind:value={picked}>
	{#each a as row}<option value={row.author}>{row.title}</option>{/each}
</select>
<input bind:value={picked.name} />
{#each b as row}<input type="radio" bind:group value={row.author} />{/each}
<input bind:value={group.name} />
<input bind:value={c.length.value} />
<input bind:value={draft.author.name} />
