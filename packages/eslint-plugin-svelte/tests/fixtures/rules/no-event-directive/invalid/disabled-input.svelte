<script>
	export let disabled;
	const handler = () => {};
</script>

<button disabled on:pointerover|capture={handler}><span>a</span></button>
<button {disabled} on:mouseenter={handler}><span>b</span></button>
<input {disabled} on:input={handler} />
<fieldset {disabled}><button on:click={handler}><span>c</span></button></fieldset>
