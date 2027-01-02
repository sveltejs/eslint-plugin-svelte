<script>
	let { id } = $props();
	let data = $state();

	function start(key) {
		const resource = $state({ value: null });
		data = resource;
		load(key).then((result) => {
			resource.value = result;
		});
	}

	$effect(() => {
		start(id);
	});
</script>

{data?.value}
