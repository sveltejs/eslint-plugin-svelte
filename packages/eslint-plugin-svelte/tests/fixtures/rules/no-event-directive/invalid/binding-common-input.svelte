<script>
	let width;
	let focused;
	let html;
	let time;
	const handler = () => {};
</script>

<video bind:clientWidth={width} on:ended={handler} on:resize={handler}></video>
<audio bind:contentRect={width} on:play={handler}></audio>
<video bind:focused on:pause={handler}></video>
<video bind:videoWidth={width} on:play={handler}></video>
<video bind:currentTime={time} on:ended={handler}></video>
<input bind:focused on:focusout={handler} />
<div contenteditable="true" bind:innerHTML={html} on:blur={handler}></div>
