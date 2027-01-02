<script>
	let { id, value = $bindable() } = $props();

	$effect(() => {
		window
			.when('resize')
			.take(1)
			.forEach(() => {
				value = window.innerWidth;
			});
	});
</script>

{value}
