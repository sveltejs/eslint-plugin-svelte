<script>
	export let link;
	const handler = () => {};
	function onKeydown() {}
</script>

<svelte:element this={'button'} on:click={handler} on:keydown={() => {}}>go</svelte:element>
<svelte:element this={link ? 'a' : 'button'} on:keydown={onKeydown}>go</svelte:element>
