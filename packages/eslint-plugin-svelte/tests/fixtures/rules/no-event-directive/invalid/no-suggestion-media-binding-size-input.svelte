<script>
	let width;
	let time;
	const handler = () => {};
</script>

<video bind:videoWidth={width} on:resize={handler}></video>
<video bind:currentTime={time} on:timeupdate={handler}></video>
