<script>
	const handler = () => {};
</script>

<form on:submit={handler} on:input|capture={handler}><input name="disabled" on:input={handler} /></form>
