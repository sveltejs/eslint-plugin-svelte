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

	let e = $state(data.e);
	$effect(() => {
		e = data.e;
	});

	let f = $state(data.f);
	$effect(() => {
		f = data.f;
	});

	const copy = { ...a };
	copy.owner.name = 'foo';
	const own = { map: data.map, b };
	own.map(1);
	const mixed = { ...data.helper, c };
	mixed.map(1);
	const { owner = data.helper, id } = f;
	({ ...owner, id }).map(1);
	let row = e[0];
	row = data.helper;
	({ ...row, name: e }).map(1);
	d = {
		get first() {
			return (this.items[0].done = true);
		}
	};
</script>
