<script>
	import { shared } from './shared.svelte.js';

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

	const picked = $state([]);
	picked.push(a[0]);
	const form = $state({});
	Object.defineProperty(form, 'owner', { value: b });
	const next = [...c];
	next[0] = { ...next[0], done: true };
	next[1].done = true;
	const index = {};
	for (const row of d) index[row.id] = row;
	index[1].name = 'foo';
	shared.owner = e;
	const box = data.box;
	box.owner = f;
	function store(target) {
		target.owner = g;
	}
	store(data.box);
</script>

<input bind:value={picked[0].name} />
<input bind:value={form.owner.name} />
