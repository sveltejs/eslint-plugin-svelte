<script>
	import Child from './Child.svelte';

	const { data } = $props();

	let a = $state(data.a);
	$effect(() => {
		a = data.a;
	});

	let b = $state(data.b);
	$effect(() => {
		b = data.b;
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

	// Other code gets only a part of the object.
	data.save(a.id);
	const getName = () => a.name;
	const name = $derived.by(getName);
	const nested = $derived(b.map((row) => row.tags.map(() => row)));
	const names = $derived(Array.from(d, (row) => row.name));
	const keys = ['id'];
	const json = $derived(JSON.stringify(e, keys, 2));
	const matched = $derived(data.rows.filter((row) => row.name.includes(f)));
</script>

{name}{nested.length}{names.length}{json}{matched.length}
<Child count={g.length} />
