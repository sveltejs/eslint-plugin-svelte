<script>
	let { id, value = $bindable() } = $props();

	$effect(() => {
		value.id = id;
	});
</script>

{value.id}
