<script>
	let { id, value = $bindable() } = $props();

	function sync() {
		value = id;
	}

	const syncBefore = () => {
		value = id;
	};

	$effect(sync);
	$effect.pre(syncBefore);
</script>

{value}
