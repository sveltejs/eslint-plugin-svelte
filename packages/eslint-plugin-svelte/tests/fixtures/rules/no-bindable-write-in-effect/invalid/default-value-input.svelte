<script>
	let { id, value = $bindable() } = $props();

	$effect(() => {
		[value = 1] = id;
		({ value = 1 } = id);
	});
</script>

{value}
