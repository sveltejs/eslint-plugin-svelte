<script>
	let { id } = $props();
	let data = $state();

	$effect(() => {
		let cancelled = false;
		load(id).then((result) => {
			if (!cancelled) data = result;
		});
		return () => {
			cancelled = true;
		};
	});

	function start() {
		const controller = new AbortController();
		load(id, controller.signal).then((result) => {
			data = result;
		});
		return () => controller.abort();
	}

	$effect(() => start());
</script>

{data}
