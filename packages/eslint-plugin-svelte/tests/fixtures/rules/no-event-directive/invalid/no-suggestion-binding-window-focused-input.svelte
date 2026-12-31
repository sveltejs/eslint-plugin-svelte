<script>
	let focused;
	const handler = () => {};
</script>

<svelte:window bind:focused on:focusout={handler} />
