<script>
	let { id } = $props();
	let data = $state();

	let controller;

	$effect(() => {
		controller?.abort();
		controller = new AbortController();
		load(id, controller.signal).then((result) => {
			data = result;
		});
	});
</script>

{data}
