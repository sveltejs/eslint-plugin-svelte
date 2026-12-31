<script>
	const handler = () => {};
</script>

<svelte:head>
	<link rel="stylesheet" href="a.css" on:error={handler} />
	<script src="a.js" on:load={handler}></script>
</svelte:head>

<img src="a.png" alt="" on:load={handler} on:error={handler} />
<img src="a.png" alt="" on:load />
<iframe title="a" on:load={handler}></iframe>
<button on:click={handler}>a</button>
