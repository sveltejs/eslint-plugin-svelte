<script>
	const handler = () => {};
</script>

<div on:click|passive={handler}></div>
<div on:touchstart|nonpassive={handler}></div>
<div on:touchmove|preventDefault={handler}></div>
