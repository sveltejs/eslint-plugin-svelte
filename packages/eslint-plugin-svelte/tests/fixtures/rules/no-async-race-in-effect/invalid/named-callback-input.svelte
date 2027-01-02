<script>
	let { id } = $props();
	let data = $state();

	async function update() {
		data = await load(id);
	}

	$effect(update);
</script>

{data}
