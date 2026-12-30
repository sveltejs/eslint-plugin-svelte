<script>
	let value = 'old';
	let element;
	const log = () => console.log(value);
</script>

<input on:input={log} bind:value />
