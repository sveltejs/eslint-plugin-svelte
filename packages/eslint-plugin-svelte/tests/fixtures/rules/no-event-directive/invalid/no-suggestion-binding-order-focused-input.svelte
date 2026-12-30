<script>
	let focused = false;
	const log = () => console.log(focused);
</script>

<input bind:focused on:focus={log} />
