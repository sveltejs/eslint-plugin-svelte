<script>
	let { stream } = $props();
	let data = $state();

	$effect(() => {
		(async () => {
			for await (data of stream) console.log(data);
		})();
	});
</script>

{data}
