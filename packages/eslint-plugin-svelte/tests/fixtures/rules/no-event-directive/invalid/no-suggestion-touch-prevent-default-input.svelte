<script>
	const handler = () => {};
</script>

<div on:touchmove={(e) => e.preventDefault()}>drag</div>
<div on:touchstart={handler}></div>
<div on:touchmove></div>
