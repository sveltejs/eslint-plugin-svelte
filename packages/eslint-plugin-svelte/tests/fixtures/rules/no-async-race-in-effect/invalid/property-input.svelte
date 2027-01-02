<script>
	let { id } = $props();
	const user = $state({});

	$effect(() => {
		load(id).then((result) => {
			user.name = result.name;
		});
	});
</script>

{user.name}
