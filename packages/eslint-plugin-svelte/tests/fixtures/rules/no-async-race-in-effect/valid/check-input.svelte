<script>
	let { id } = $props();
	let data = $state();

	let runs = 0;

	$effect(() => {
		const current = id;
		load(current).then((result) => {
			if (current === id) data = result;
		});
	});

	$effect(() => {
		const run = ++runs;
		load(id).then((items) => {
			if (run !== runs) return;
			items.forEach((item) => {
				data = item;
			});
		});
	});

	async function update(current) {
		const isLatest = createCheck();
		const result = await load(current);
		if (!isLatest()) return;
		data = result;
	}

	$effect(() => {
		update(id);
	});

	async function updateWithFlag(current) {
		const run = ++runs;
		const result = await load(current);
		const isStale = run !== runs;
		if (isStale) return;
		data = result;
	}

	$effect(() => {
		updateWithFlag(id);
	});
</script>

{data}
