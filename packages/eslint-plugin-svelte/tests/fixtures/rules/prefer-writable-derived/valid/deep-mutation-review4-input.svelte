<script>
	import * as _ from 'lodash-es';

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

	const user = $derived(_.get(a, 'user'));
	const owner = $derived(Reflect.get(b, 'owner'));
	c.slice(1).reduce((previous, current) => {
		previous.end = current.start - 1;
		return current;
	}, c[0]);
	function* visible() {
		for (const row of d) yield row;
	}
	const selected = $derived((data.reset, e[0]));
	new data.Match(...f);
</script>

<input bind:value={user.name} />
<input bind:value={owner.name} />
{#each visible() as row}<input bind:value={row.name} />{/each}
<input bind:value={selected.name} />
