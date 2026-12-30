<script>
	export let disabled;
	const handler = () => {};
</script>

<button {disabled} on:click={handler}><span>a</span></button>
