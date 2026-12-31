<script>
	const { data } = $props();

	let a = $state(data.a);
	$effect(() => {
		a = data.a;
	});

	const JSON = data.serializer;
	JSON.stringify(a);
</script>
