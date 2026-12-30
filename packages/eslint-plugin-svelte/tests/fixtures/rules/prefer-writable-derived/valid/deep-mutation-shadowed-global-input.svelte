<script>
	const { data } = $props();
	const console = {
		log(x, y) {
			y.name = 'mutated';
		}
	};
	let a = $state(data.a);
	$effect(() => {
		a = data.a;
	});
	let b = $state(data.b);
	$effect(() => {
		b = data.b;
	});
	console.log(a, b);
</script>

<p>{a.name} {b.name}</p>
