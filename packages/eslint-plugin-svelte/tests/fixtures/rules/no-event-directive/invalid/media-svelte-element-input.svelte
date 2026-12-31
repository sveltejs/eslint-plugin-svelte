<script>
	export let video;
	const handler = () => {};
</script>

<svelte:element this={video ? 'video' : 'audio'} on:click={handler} />
<svelte:element this={video ? 'img' : 'div'} on:error={handler} />
<video on:error={handler}></video>
