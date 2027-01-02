<script>
	import { track } from './track.js';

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

	const form = $state({ draft: {} });
	Object.assign(form.draft, a);
	b.reduce((previous, current) => {
		if (previous) previous.end = current.start - 1;
		return current;
	}, undefined);
	const visible = $derived(f.values().drop(1).take(5).toArray());
</script>

<div in:track={c}></div>
{#each data.rows as row (row)}<div animate:track={d}>{row}</div>{/each}
<button is="edit-user" user={e}>Edit</button>
{#each visible as row}<input bind:value={row.name} />{/each}
