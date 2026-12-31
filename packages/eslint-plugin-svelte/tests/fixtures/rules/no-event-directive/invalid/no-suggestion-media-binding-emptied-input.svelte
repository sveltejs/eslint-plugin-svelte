<script>
	let paused;
	let seekable;
	const handler = () => {};
</script>

<audio bind:paused on:emptied={handler}></audio>
<video bind:seekable on:durationchange={handler}></video>
