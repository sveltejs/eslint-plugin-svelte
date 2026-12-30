<script>
	let value = 'old';
	const log = () => console.log(value);
</script>

<input bind:value on:input={log} />
