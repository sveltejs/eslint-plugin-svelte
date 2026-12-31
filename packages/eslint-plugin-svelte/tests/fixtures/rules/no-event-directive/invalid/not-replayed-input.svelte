<script>
	const action = () => {};
	const handler = () => {};
</script>

<svelte:window on:load={handler} />
<img src="a.png" alt="" on:load|capture={handler} on:click={handler} />
<img src="a.png" alt="" on:load={handler} use:action />
<video on:error={handler}></video>
<svelte:element this={'img'} on:load={handler} />
