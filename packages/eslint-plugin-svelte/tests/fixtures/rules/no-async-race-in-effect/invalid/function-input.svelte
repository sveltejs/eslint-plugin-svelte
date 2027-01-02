<script>
	let { id } = $props();
	let data = $state();

	let error = $state();

	async function update() {
		try {
			const result = await load(id);
			const items = result.items.filter(Boolean);
			data = items;
		} catch (e) {
			error = e;
		}
	}

	$effect(() => {
		update();
	});

	const updateError = async (current) => {
		try {
			await load(current);
		} catch (e) {
			error = e;
		}
	};

	$effect(() => {
		updateError(id);
	});

	function set(result) {
		data = result;
	}

	$effect(() => {
		load(id).then((result) => {
			set(result);
		});
	});
</script>

{data}{error}
