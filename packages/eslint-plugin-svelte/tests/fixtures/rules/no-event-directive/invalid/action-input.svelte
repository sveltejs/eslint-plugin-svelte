<script>
	const action = () => {};
	const handler = () => {};
</script>

<div on:click={handler} on:introstart={handler} use:action>text {action.name}<!-- comment --></div>
<div on:click={handler}><input use:action /></div>
<div {@attach action} on:click={handler}></div>
<svelte:element this={'div'} use:action on:click={handler}><b>a</b></svelte:element>
