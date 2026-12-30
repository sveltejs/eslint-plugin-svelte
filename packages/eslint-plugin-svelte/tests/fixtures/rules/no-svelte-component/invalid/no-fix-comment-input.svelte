<script>
	let { X } = $props();
</script>

<svelte:component this={/* comment */ X} />
<svelte:component
	/* use this component for the current route */
	this={X}
/>
<svelte:component
	a="1" // comment
	this={X}
/>
<svelte:component this="{X}"class="some stuff" />
