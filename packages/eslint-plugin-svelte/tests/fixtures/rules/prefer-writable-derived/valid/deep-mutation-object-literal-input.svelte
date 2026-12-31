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

	const copy = { ...a };
	copy.owner.name = 'foo';
	const own = { map: data.map, b };
	own.map(1);
	const mixed = { ...data.helper, c };
	mixed.map(1);
	d = {
		get first() {
			return (this.items[0].done = true);
		}
	};
</script>
