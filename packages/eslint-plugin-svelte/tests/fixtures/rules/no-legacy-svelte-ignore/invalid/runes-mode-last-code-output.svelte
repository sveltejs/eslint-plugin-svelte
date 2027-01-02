<script>
	let { src } = $props();

	// svelte-ignore state_referenced_locally, ownership_invalid_mutation
	let current = $state(src);
</script>

<!-- svelte-ignore a11y_autofocus, a11y_missing_attribute-->
<img src={current} autofocus />
