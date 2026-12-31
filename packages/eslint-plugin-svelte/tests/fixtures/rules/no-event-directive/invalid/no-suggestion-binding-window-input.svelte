<script>
	let width;
	let y;
	const handler = () => {};
</script>

<svelte:window bind:innerWidth={width} bind:scrollY={y} on:resize={handler} on:scroll={handler} />
