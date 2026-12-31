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

	const merged = $derived(a.reduce((all, row) => ({ ...all, ...row })));
	b.reduce((all, row) => {
		const last = all.at(-1);
		if (last) last.end = Math.max(last.end, row.end);
		return [...all, row];
	}, []);
	const visible = $derived(new Set(c).difference(data.hidden));
	const form = $state({});
	Reflect.set(form, 'owner', d);
	const fields = $derived({ owner: e });
	const chosen = $derived(Reflect.get(fields, data.field));
	const ready = $derived(Promise.resolve(f));
</script>

<input bind:value={merged.name} />
{#each visible as row (row)}<input bind:value={row.name} />{/each}
<input bind:value={form.owner.name} />
<input bind:value={chosen.name} />
{#await ready then row}<input bind:value={row.name} />{/await}
