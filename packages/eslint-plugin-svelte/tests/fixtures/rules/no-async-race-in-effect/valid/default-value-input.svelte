<script>
	let { id, fallback } = $props();
	let data = $state();

	$effect(() => {
		load(id).then(({ items = fallback }) => {
			if (!items.length) data = fallback;
		});
	});
</script>

{data}
