<script>
	let { value } = $props();
</script>

<!-- svelte-ignore a11y_autofocus (not a11y_hidden) -->
<input autofocus {value} />

<!-- svelte-ignore a11y_autofocus a11y_hidden -->
<input autofocus {value} />
