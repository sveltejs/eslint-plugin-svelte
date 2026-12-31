<script>
	export let video;
	export let tag;
	const attrs = {};
	const handler = () => {};
</script>

<svelte:element this={video ? 'video' : 'audio'} on:error={handler} />
<svelte:element this={'video'} on:click|capture={handler} />
<svelte:element this={tag} on:error={handler} />
<audio {...attrs} on:error={handler}></audio>
