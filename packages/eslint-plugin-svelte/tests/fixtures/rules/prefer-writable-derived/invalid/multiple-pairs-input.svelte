<script>
	const { data } = $props();

	let read = $state(data.read);
	$effect(() => {
		read = data.read;
	});

	let changed = $state(data.changed);
	$effect(() => {
		changed = data.changed;
	});
	changed.name = 'foo';
</script>

<p>{read.name} {changed.name}</p>
