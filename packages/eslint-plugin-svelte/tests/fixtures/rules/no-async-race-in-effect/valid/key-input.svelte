<script>
	let { id } = $props();
	const users = $state({});

	$effect(() => {
		const key = id;
		load(key).then((result) => {
			users[key] = result;
		});
	});
</script>

{users[id]}
