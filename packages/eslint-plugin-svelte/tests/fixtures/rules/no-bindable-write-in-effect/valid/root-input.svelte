<script>
	let { id, value = $bindable() } = $props();

	$effect.root(() => {
		value = id;
	});
</script>

{value}
