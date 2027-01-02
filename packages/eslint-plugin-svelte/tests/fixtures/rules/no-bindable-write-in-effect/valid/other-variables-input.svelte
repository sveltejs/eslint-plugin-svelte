<script>
	let { id, other, value = $bindable() } = $props();
	let data = $state();

	$effect(() => {
		data = id;
		other = id;
	});

	$effect(() => {
		let value;
		value = id;
		console.log(value);
	});
</script>

{value}{data}
