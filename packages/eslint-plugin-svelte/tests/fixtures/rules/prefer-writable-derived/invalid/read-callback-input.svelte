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

	const { format } = data;
	const labels = $derived(a.map((row, i) => format(i) + row.name));
	const clean = $derived.by(() => {
		const copy = b.slice();
		copy.forEach((row, i, all) => {
			all[i] = row.trim();
		});
		return copy;
	});
	const params = new URLSearchParams();
	params.set('id', d.id);
	const form = $state({ id: null });
	const groups = $derived(Object.groupBy(f, (row) => row.kind));
</script>

{labels.join()}{clean.join()}{params}
{#each Object.entries(c) as [id, row]}<Child {id} />{row.name}{/each}
<select bind:value={form.id}><option value={e.id}>{e.name}</option></select>
{form.id}{groups.a[0].name}
