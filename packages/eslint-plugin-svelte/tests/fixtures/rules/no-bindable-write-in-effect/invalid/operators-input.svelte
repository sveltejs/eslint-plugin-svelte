<script>
	let { id, a = $bindable(0), b: renamed = $bindable(0) } = $props();

	$effect(() => {
		a++;
		a += id;
		[a, renamed] = id;
		({ a } = id);
	});
</script>

{a}{renamed}
