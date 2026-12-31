<script>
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

	function update(id) {
		a = a.filter((row) => row.id !== id);
		b = [...b, id];
		c = c.map((row) => (row.id === id ? { ...row, done: !row.done } : row));
		d = { ...d, id };
	}
</script>

<button onclick={() => update(1)}>{a.length}{b.length}{c.length}{d.id}</button>
