<script>
	import Child from './Child.svelte';

	const { data } = $props();

	let a = $state(data.a);
	$effect(() => {
		a = data.a;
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

	const getA = () => a;
	getA().name = 'foo';
</script>

{@render data.row(e)}
<Child onclick={() => c} />
<div {@attach () => d}></div>
