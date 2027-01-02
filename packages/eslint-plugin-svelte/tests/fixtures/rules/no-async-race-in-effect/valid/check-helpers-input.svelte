<script>
	let { id } = $props();
	let data = $state();

	let runs = 0;

	function isCurrent(run) {
		return run === runs;
	}

	function set(result) {
		data = result;
	}

	$effect(() => {
		const run = ++runs;
		load(id).then((result) => {
			const isAccepted = result.ok && run === runs;
			if (isAccepted) data = result;
		});
	});

	$effect(() => {
		const run = ++runs;
		load(id).then((result) => {
			if (!isCurrent(run)) return;
			set(result);
		});
	});
</script>

{data}
