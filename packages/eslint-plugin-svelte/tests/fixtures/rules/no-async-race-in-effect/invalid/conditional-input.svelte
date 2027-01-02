<script>
	let { id } = $props();
	let data = $state();

	async function update() {
		data = id ? await load(id) : null;
	}

	$effect(() => {
		update();
	});
</script>

{data}
