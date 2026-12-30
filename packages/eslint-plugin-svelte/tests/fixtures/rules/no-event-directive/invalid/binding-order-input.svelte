<script>
	let value = 'old';
	let element;
	const log = () => console.log(value);
</script>

<input bind:value on:keydown={log} />
<input on:focus={log} bind:value />
<div on:click={log} bind:this={element}></div>
