<script>
	let { id } = $props();
	let data = $state();

	$effect(() => {
		data = id;
		load(id).then((result) => {
			let local = result;
			console.log(local);
			data = null;
		});
	});

	async function update(current) {
		await load(current);
		data = current;
	}

	$effect(() => {
		update(id);
	});
</script>

{data}
