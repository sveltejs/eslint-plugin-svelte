<script>
	let width;
	let y;
	let active;
	const handler = () => {};
</script>

<svelte:window bind:innerWidth={width} bind:scrollY={y} on:resize={handler} on:scroll={handler} />
<svelte:document bind:activeElement={active} on:focusin={handler} />
<svelte:body bind:focused={active} on:focus={handler} />
