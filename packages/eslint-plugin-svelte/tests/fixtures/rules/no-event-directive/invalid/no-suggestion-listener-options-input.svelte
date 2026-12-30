<script>
	const handler = () => {};
</script>

<div on:touchmove|capture|preventDefault={handler}><span>drag</span></div>
<div on:touchstart|capture|once={handler}></div>
<div on:touchmove|nonpassive|capture={handler}></div>
<div on:click|passive|capture|once|self={handler}></div>
<div on:mouseenter|capture|once={handler}></div>
<div on:click|passive|capture></div>
<div on:touchmove|capture></div>
