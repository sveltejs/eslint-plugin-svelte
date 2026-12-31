<script>
	const handler = () => {};
</script>

<button {...$$restProps} on:click={handler}><span>may be disabled</span></button>
<div {...$$restProps} on:click={handler}><span>never disabled</span></div>
<button {...$$restProps} on:mouseenter={handler}><span>not delegated</span></button>
