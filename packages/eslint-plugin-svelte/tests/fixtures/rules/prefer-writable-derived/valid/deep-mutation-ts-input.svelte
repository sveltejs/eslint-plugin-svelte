<script lang="ts">
	import Child from './Child.svelte';

	const { data }: { data: any } = $props();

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

	let e = $state<any>(null);
	$effect(() => {
		e = data.e ? 'all' : null;
	});

	let f = $state<any>(null);
	$effect(() => {
		f = data.f ? 'all' : null;
	});

	let g = $state<any>(null);
	$effect(() => {
		g = data.g ? 'all' : null;
	});

	(a as { name: string }).name = 'foo';
	b!.items!.push(1);
	const row = c satisfies unknown;
	row.name = 'foo';
	class Box {
		constructor(private value: any = d) {}
		rename() {
			this.value.name = 'foo';
		}
	}
	new Box().rename();
	(g satisfies unknown) = data.next;
</script>

<Child bind:value={e as { name: string }} />
<Child bind:value={f!} />
<input bind:value={e.name} />
<input bind:value={f.name} />
<input bind:value={g.name} />
