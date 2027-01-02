<script>
	let { id } = $props();
	let data = $state();

	let isLoading = $state(false);
	let started = false;

	$effect(() => {
		if (isLoading) return;
		isLoading = true;
		load(id).then((result) => {
			data = result;
			isLoading = false;
		});
	});

	$effect(() => {
		if (started || !id) return;
		started = true;
		load(id).then((result) => {
			data = result;
		});
	});
</script>

{data}
