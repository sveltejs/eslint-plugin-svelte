<script>
	const handler = () => {};
</script>

<form on:submit|preventDefault|stopPropagation={handler}></form>
<form on:submit|preventDefault></form>
<div on:touchmove|preventDefault={handler}></div>
<div on:click|passive|once|self={handler}></div>
<color-picker on:change|once={handler}></color-picker>
