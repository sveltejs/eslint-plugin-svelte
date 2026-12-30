<script>
	export let disabled;
	const handler = () => {};
</script>

<fieldset disabled={disabled} on:pointerover={handler}><span>a</span></fieldset>
