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

	const form = $state({ owner: null });
	const picked = $state(data.picked);
	picked.push(b[0]);
	const actions = $derived(
		Array.from(c, (row) => () => {
			row.name = 'foo';
		})
	);
	const box = $state({});
	Reflect.set(box, 'owner', d[0]);
	box.owner.name = 'foo';
	const selected = $derived(Promise.resolve(e[0]));
	const size = $derived(f[0].length);
	Object.freeze(g).owner.name = 'foo';
	new WeakRef(h).deref().name = 'foo';
	i.date.setDate(1);
</script>

<select bind:value={form.owner}><option value={a[0].author}>a</option></select>
<input bind:value={form.owner.name} />
{#each picked as row}<input bind:value={row.name} />{/each}
<button onclick={actions[0]}>Edit</button>
{#await selected then row}<input bind:value={row.name} />{/await}
<input bind:value={size.unit} />
