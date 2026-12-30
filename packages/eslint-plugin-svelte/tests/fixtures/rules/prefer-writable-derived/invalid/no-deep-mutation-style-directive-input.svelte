<script>
	const { data } = $props();
	let color = $state(data.color);
	$effect(() => {
		color = data.color;
	});
	let width = $state(data.width);
	$effect(() => {
		width = data.width;
	});
	let opacity = $state(data.opacity);
	$effect(() => {
		opacity = data.opacity;
	});
</script>

<div style:color style:width|important style:opacity></div>
