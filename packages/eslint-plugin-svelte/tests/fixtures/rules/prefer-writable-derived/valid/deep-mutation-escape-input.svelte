<script>
	import { store, action } from './store.js';
	import Child from './Child.svelte';

	let { data, picked } = $props();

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

	let k = $state(data.k);
	$effect(() => {
		k = data.k;
	});

	let l = $state(data.l);
	$effect(() => {
		l = data.l;
	});

	let m = $state(`${data.m}`);
	$effect(() => {
		m = `${data.m}`;
	});

	picked = a;
	$store = b;
	data.box = c;
	data.save(d);
	export const shared = e;
</script>

<Child {f} />
<Child bind:g />
<my-element {h}></my-element>
<div use:action={i}></div>
<slot {k} />
<select bind:value={m}><option value={data}>m</option></select>
<Child {m} />
<select bind:value={picked}><option value={l}>l</option></select>
