<script>
	const attrs = {};
	const handler = () => {};
</script>

<div {...attrs} on:touchmove|capture={(e) => e.preventDefault()}></div>
<svelte:element this={'div'} on:touchmove|capture={(e) => e.preventDefault()} />
