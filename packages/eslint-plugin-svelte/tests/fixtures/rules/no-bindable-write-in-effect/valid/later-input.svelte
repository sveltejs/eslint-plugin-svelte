<script>
	let { id, value = $bindable() } = $props();

	$effect(() => {
		const timer = setTimeout(() => {
			value = id;
		});
		return () => {
			clearTimeout(timer);
			value = null;
		};
	});

	$effect(() => {
		(async () => {
			value = await load(id);
		})();
	});
</script>

{value}
