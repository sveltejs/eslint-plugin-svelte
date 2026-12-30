<script>
	let { ...rest } = $props();
</script>

<form {...rest}>
	<button formaction="/other-app">Submit</button>
</form>
