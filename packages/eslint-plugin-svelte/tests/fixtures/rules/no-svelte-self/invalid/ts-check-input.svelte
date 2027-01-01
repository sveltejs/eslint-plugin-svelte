<script>
	// @ts-check
	/** @type {{ depth: number }} */
	let { depth } = $props();
</script>

{#if depth > 0}
	<svelte:self depth={depth - 1} />
{/if}
