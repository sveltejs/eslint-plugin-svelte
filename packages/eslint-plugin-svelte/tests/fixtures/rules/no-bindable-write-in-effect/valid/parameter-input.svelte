<script>
	let { id, value = $bindable() } = $props();

	function setup(onUpdate) {
		value = true;
		$effect(onUpdate);
	}

	setup(() => console.log(id));
</script>

{value}
