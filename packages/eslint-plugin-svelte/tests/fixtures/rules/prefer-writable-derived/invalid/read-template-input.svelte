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

	let h = $state(data.h);
	$effect(() => {
		h = data.h;
	});

	let i = $state(data.i);
	$effect(() => {
		i = data.i;
	});
</script>

<p title={a.name} class={{ active: a.active }} style:color={a.color} {...a.attrs}>{a.name}</p>
{#if b}{b.name}{/if}
{#each c as { id, name }, i (id)}{i}{name}{/each}
{#await d then row}{row.name}{/await}
<e.Icon />
<svelte:element this={e.tag} />
<input bind:value={f} />
<Child empty={!g} many={g.length > 1} label="x">{g.name}</Child>
{#each Object.entries(h) as [key, row]}{key}{row.name}{/each}
<button onclick={() => (i = i.slice(1))}>{i.length}</button>
