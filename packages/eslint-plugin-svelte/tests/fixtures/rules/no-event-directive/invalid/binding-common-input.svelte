<script>
	let width;
	let focused;
	let html;
	const handler = () => {};
</script>

<video bind:clientWidth={width} on:ended={handler} on:resize={handler}></video>
<audio bind:contentRect={width} on:play={handler}></audio>
<video bind:focused on:pause={handler}></video>
<input bind:focused on:focusout={handler} />
<div contenteditable="true" bind:innerHTML={html} on:blur={handler}></div>
