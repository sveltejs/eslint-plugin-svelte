<script>
	let value = 'old';
	let element;
	const log = () => console.log(value);
</script>

<video on:play={log} bind:paused={value}></video>
