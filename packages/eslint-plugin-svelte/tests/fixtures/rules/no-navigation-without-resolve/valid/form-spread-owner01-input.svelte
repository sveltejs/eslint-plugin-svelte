<script>
	let { ...rest } = $props();
</script>

<form {...rest}>
	<button formaction="/other-app">Submit</button>
</form>

<form id="other" {...rest}></form>
<input type="submit" form="other" formaction="/other-app" />
