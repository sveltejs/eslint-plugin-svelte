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

	let draft;
	draft = a = { name: 'new' };
	draft.name = 'foo';
	(b = data.next).name = 'foo';
	data.save((c = data.next));
	const reset = () => (d = data.next);
	reset().name = 'foo';
</script>

<Child value={(e = data.next)} />
{#each (f = data.next) as row}<input bind:value={row.name} />{/each}
