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

	// These only read the object, but the rule doesn't follow it here. See the docs.
	const getName = () => a.name;
	const name = $derived.by(getName);
	const nested = $derived(b.map((row) => row.tags.map(() => row)));
	const joined = $derived(c.slice().concat(c.slice()));
	const names = $derived(Array.from(d, (row) => row.name));
	const keys = ['id'];
	const json = $derived(JSON.stringify(e, keys, 2));
	const sorted = $derived(f.toSorted((x, y) => x.name.localeCompare(y.name)));
</script>

{name}{nested.length}{joined.length}{names.length}{json}{sorted.length}
<Child count={g.length} />
