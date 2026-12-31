<script>
	import Child from './Child.svelte';

	const { data } = $props();

	let a = $state(data.count * 2);
	$effect(() => {
		a = data.count * 2;
	});

	let b = $state(data.count > 1);
	$effect(() => {
		b = data.count > 1;
	});

	let c = $state(`${data.name}`);
	$effect(() => {
		c = `${data.name}`;
	});

	function reset() {
		a = 0;
		b = false;
		c = '';
	}
	data.save(a, b, c, reset);
</script>

<Child {a} {b} {c} />
