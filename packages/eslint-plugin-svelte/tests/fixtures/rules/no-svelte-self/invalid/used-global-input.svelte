<script>
	let { depth } = $props();
	console.log(UsedGlobalInput);
</script>

{#if depth > 0}
	<svelte:self depth={depth - 1} />
{/if}
