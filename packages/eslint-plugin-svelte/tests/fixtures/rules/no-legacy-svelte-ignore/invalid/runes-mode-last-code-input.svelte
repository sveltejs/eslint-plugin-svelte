<script>
	let { src } = $props();

	// svelte-ignore state_referenced_locally, ownership-invalid-mutation
	let current = $state(src);
</script>

<!-- svelte-ignore a11y_autofocus, a11y-missing-attribute-->
<img src={current} autofocus />
