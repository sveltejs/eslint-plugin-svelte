<script>
	let { id, value = $bindable() } = $props();

	$effect(() => {
		value = id;
	});

	$effect.pre(() => {
		value = id;
	});

	$effect(() => (value = id));
</script>

{value}
