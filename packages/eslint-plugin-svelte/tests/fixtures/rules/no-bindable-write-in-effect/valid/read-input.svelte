<script>
	let { id, value = $bindable() } = $props();

	$effect(() => {
		console.log(value, id);
	});
</script>
