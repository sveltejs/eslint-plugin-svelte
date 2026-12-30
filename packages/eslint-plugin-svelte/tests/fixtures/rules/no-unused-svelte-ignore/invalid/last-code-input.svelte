<script>
	// svelte-ignore export_let_unused, unknown_code_a
	let { a } = $props();
</script>

<!--svelte-ignore a11y_autofocus, a11y_missing_attribute-->
<input autofocus value={a} />
