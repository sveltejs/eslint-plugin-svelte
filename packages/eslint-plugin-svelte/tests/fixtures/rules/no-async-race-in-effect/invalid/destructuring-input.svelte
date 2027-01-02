<script>
	let { id } = $props();
	let data = $state();

	$effect(() => {
		load(id).then((result) => {
			({ data } = result);
		});
	});
</script>

{data}
