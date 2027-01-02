<script>
	let { urls, pending = $bindable(0) } = $props();

	$effect(() => {
		(async () => {
			await Promise.all(
				urls.map(async (url) => {
					pending++;
					await fetch(url);
					pending--;
				})
			);
		})();
	});
</script>

{pending}
