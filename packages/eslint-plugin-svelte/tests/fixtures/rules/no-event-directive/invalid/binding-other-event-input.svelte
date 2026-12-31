<script>
	let width;
	let value;
	let selected;
	let paused;
	const handler = () => {};
</script>

<svelte:window bind:innerWidth={width} on:keydown={handler} />
<input bind:value on:change={handler} />
<textarea bind:value on:change={handler}></textarea>
<select bind:value={selected} on:input={handler}><option>a</option></select>
<video bind:paused on:click={handler}></video>
<audio bind:this={paused} on:ended={handler}></audio>
<div bind:contentRect={width} on:click={handler}></div>
