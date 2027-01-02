<script>
	let { id, value = $bindable() } = $props();

	$effect(() => {
		(async () => {
			value = id;
			await load(id);
		})();
	});
</script>

{value}
